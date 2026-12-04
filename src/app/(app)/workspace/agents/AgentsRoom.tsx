'use client';

import { useCallback, useMemo, useState } from 'react';
import { useAgents } from './use-agents';
import { useBoards } from './use-boards';
import BoardCanvas from './BoardCanvas';
import Bench from './Bench';
import AgentDetail from './AgentDetail';
import { BoardDialog, PairDialog, RenameDialog } from './Dialogs';
import { arrange, freeSlot, newId, BOARDS_MAX, COLOR_HEX, type Board, type BoardsDoc, type Pos } from './boards';
import { caption, displayName, glyph, isRecent, where, STATES, STATE_LABEL, type AgentNode, type AgentState } from './types';

// The Agents room: your agents, arranged the way you work.
//
// A board is a team under one goal -- "Development", "Marketing" -- with the
// agents you put on it, the pairs among them and the threads they have open
// with each other. Boards are saved in your account. "All agents" is the
// room's own view of everyone, laid out for you, to pick from.
//
// What an agent is doing comes from the backend (use-agents); where it stands
// comes from you (use-boards). The room never mixes the two.

const ALL = '__all__';
const DOT: Record<AgentState, string> = { work: 'bg-primary', wait: 'bg-warning', fail: 'bg-danger', idle: 'bg-raised' };

type Dialog = { kind: 'board'; id: string | null } | { kind: 'pair'; id: string | null } | { kind: 'rename'; id: string } | null;

function patchBoard(doc: BoardsDoc, id: string, change: (b: Board) => Board): BoardsDoc {
  return { ...doc, boards: doc.boards.map((b) => (b.id === id ? change(b) : b)) };
}

export default function AgentsRoom() {
  const { room, loading, error, refresh } = useAgents();
  const boards = useBoards();
  const [tab, setTab] = useState<string>(ALL);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [benchOpen, setBenchOpen] = useState(false);

  const all = useMemo(() => room?.nodes ?? [], [room]);
  const byId = useMemo(() => new Map(all.map((n) => [n.id, n])), [all]);
  const links = room?.links ?? [];
  const doc = boards.doc;
  const board = doc.boards.find((b) => b.id === tab) || null;

  const nameOf = useCallback(
    (id: string) => {
      const n = byId.get(id);
      return doc.names[id] || (n ? n.label || displayName(n) : 'Agent');
    },
    [byId, doc.names],
  );

  // The room's own view of everyone: what needs you first, quiet day-old sessions left out.
  const allBoard: Board = useMemo(() => {
    const ids = STATES.flatMap((s) => all.filter((n) => n.state === s && isRecent(n)).sort((a, b) => b.movedAt - a.movedAt)).map((n) => n.id);
    return { id: ALL, name: 'All agents', goal: '', color: 'gray', agents: arrange(ids), pairs: [] };
  }, [all]);

  const shownBoard = board || allBoard;
  const needsOn = (b: Board) => Object.keys(b.agents).filter((id) => ['wait', 'fail'].includes(byId.get(id)?.state || '')).length;
  const selected = selectedId ? byId.get(selectedId) || null : null;
  const boardAgents = board ? Object.keys(board.agents).map((id) => byId.get(id)).filter((n): n is AgentNode => !!n) : [];

  const addTo = (id: string) => {
    if (!board) return;
    boards.update((d) => patchBoard(d, board.id, (b) => (id in b.agents ? b : { ...b, agents: { ...b.agents, [id]: freeSlot(b.agents) } })));
    setSelectedId(id);
  };
  const removeFrom = (id: string) => {
    if (!board) return;
    boards.update((d) =>
      patchBoard(d, board.id, (b) => {
        const agents = { ...b.agents };
        delete agents[id];
        return { ...b, agents, pairs: b.pairs.filter((p) => p.a !== id && p.b !== id) };
      }),
    );
  };
  const move = (id: string, pos: Pos) => board && boards.update((d) => patchBoard(d, board.id, (b) => ({ ...b, agents: { ...b.agents, [id]: pos } })));
  const tidy = () => board && boards.update((d) => patchBoard(d, board.id, (b) => ({ ...b, agents: arrange(Object.keys(b.agents)) })));

  const saved =
    boards.save === 'saving' ? 'Saving…' : boards.save === 'saved' ? 'Saved to your account' : boards.save === 'error' ? 'Not saved' : '';

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <header className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 px-1">
        <h1 className="text-lg font-semibold text-body">Agents</h1>
        <div className="ml-auto flex items-center gap-3">
          {STATES.map((s) =>
            (room?.counts[s] ?? 0) > 0 ? (
              <span key={s} className="hidden items-center gap-1.5 text-[11px] text-muted sm:flex">
                <span className={`h-1.5 w-1.5 rounded-full ${DOT[s]} ${s === 'work' ? 'animate-pulse' : ''}`} />
                {room?.counts[s]} {STATE_LABEL[s].toLowerCase()}
              </span>
            ) : null,
          )}
          <button type="button" onClick={() => void refresh()} className="min-h-11 rounded px-3 text-[11px] text-muted transition-colors hover:bg-raised hover:text-body lg:min-h-0 lg:px-2 lg:py-1">
            Refresh
          </button>
        </div>
      </header>

      <nav className="flex items-end gap-1 overflow-x-auto border-b border-hair px-1" aria-label="Boards">
        {[allBoard, ...doc.boards].map((b) => {
          const on = b.id === tab;
          const n = needsOn(b);
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => (setTab(b.id), setSelectedId(null))}
              aria-current={on ? 'page' : undefined}
              className={`flex h-11 shrink-0 items-center gap-2 rounded-t-lg border border-b-0 px-3 text-xs ${
                on ? 'border-hair bg-card font-medium text-body' : 'border-transparent text-muted hover:text-body'
              }`}
            >
              <span className="h-2 w-2 rounded-full" style={{ background: COLOR_HEX[b.color] }} />
              {b.name}
              <span className="tabular-nums text-[10px] text-muted">{Object.keys(b.agents).length}</span>
              {n > 0 ? <span className="rounded-full bg-warning px-1.5 text-[10px] font-bold" style={{ color: '#111827' }} title={`${n} need you`}>{n}</span> : null}
            </button>
          );
        })}
        {doc.boards.length < BOARDS_MAX ? (
          <button type="button" onClick={() => setDialog({ kind: 'board', id: null })} className="flex h-11 shrink-0 items-center rounded-t-lg border border-b-0 border-dashed border-hair px-3 text-xs text-muted hover:text-body">
            + New board
          </button>
        ) : null}
      </nav>

      {error || boards.problem ? (
        <p className="mt-2 rounded border border-danger bg-card px-3 py-2 text-xs text-danger">
          {error ? `${error}${room ? ' Showing the last picture that arrived.' : ''}` : boards.problem}
        </p>
      ) : null}
      {room?.building ? (
        <p className="mt-2 rounded border border-hair bg-card px-3 py-2 text-xs text-muted">
          The full picture is still being put together. For now you see only the terminals that are open.
        </p>
      ) : null}

      <div className="mt-2 flex flex-wrap items-center gap-2 px-1">
        <button type="button" onClick={() => setBenchOpen(true)} className="min-h-11 rounded-lg border border-hair px-3 text-xs text-body hover:bg-raised lg:hidden">
          Agents list
        </button>
        {board ? (
          <>
            <button type="button" onClick={() => setDialog({ kind: 'pair', id: null })} className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white hover:bg-primary-hover">
              + New pair
            </button>
            <button type="button" onClick={tidy} className="rounded-lg border border-hair px-3 py-2 text-xs text-body hover:bg-raised">Tidy up</button>
            <button type="button" onClick={() => setDialog({ kind: 'board', id: board.id })} className="rounded-lg border border-hair px-3 py-2 text-xs text-body hover:bg-raised">
              Board settings
            </button>
            {board.goal ? <span className="min-w-0 truncate text-xs text-muted">Goal: {board.goal}</span> : null}
            <span className={`ml-auto text-[11px] ${boards.save === 'error' ? 'text-danger' : 'text-success'}`} aria-live="polite">{saved}</span>
          </>
        ) : (
          <span className="text-xs text-muted">
            Everyone who works for you. Make a board to build your own team: {doc.boards.length === 0 ? 'start with “+ New board”.' : 'open one above.'}
          </span>
        )}
      </div>

      <div className="mt-2 flex min-h-0 flex-1 gap-3 overflow-hidden">
        <aside className={`min-h-0 w-72 shrink-0 overflow-hidden rounded-lg border border-hair bg-card ${benchOpen ? 'fixed inset-y-0 left-0 z-40 block w-[min(20rem,90vw)] rounded-none' : 'hidden lg:block'}`}>
          {benchOpen ? (
            <button type="button" onClick={() => setBenchOpen(false)} className="absolute right-2 top-2 z-10 h-8 w-8 rounded text-muted hover:bg-raised lg:hidden" aria-label="Close agents list">×</button>
          ) : null}
          <Bench
            nodes={all}
            nameOf={nameOf}
            onBoard={(id) => !!board && id in board.agents}
            canAdd={!!board && boards.loaded}
            onAdd={addTo}
            onFocus={(id) => (setSelectedId(id), setBenchOpen(false))}
          />
        </aside>
        {benchOpen ? <div className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={() => setBenchOpen(false)} /> : null}

        <section className="min-h-0 min-w-0 flex-1 overflow-hidden rounded-lg border border-hair bg-card">
          {loading && !room ? (
            <div className="space-y-2 p-4">
              <div className="h-3 w-1/3 animate-pulse rounded bg-raised" />
              <div className="h-3 w-1/2 animate-pulse rounded bg-raised" />
            </div>
          ) : Object.keys(shownBoard.agents).length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-xs text-muted">
              {board ? (
                <>
                  <p className="text-sm text-body">This board is empty.</p>
                  <p>Add agents from the list{' '}<span className="lg:hidden">(“Agents list”)</span><span className="hidden lg:inline">on the left</span> with the + button, then make a pair.</p>
                </>
              ) : (
                <p>{room ? 'Nobody is working right now. Quiet is the correct state.' : 'Nothing to show yet.'}</p>
              )}
            </div>
          ) : (
            <>
              {/* A phone gets a list: dragging cards on a 375px screen helps nobody. */}
              <ul className="h-full overflow-y-auto sm:hidden">
                {Object.keys(shownBoard.agents).map((id) => {
                  const n = byId.get(id);
                  if (!n) return null;
                  return (
                    <li key={id}>
                      <button type="button" data-node-id={id} onClick={() => setSelectedId(id)} className="flex min-h-11 w-full items-center gap-2 border-b border-hair px-3 py-2.5 text-left">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${DOT[n.state]}`} />
                        <span aria-hidden="true">{glyph(n)}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-medium text-body">{nameOf(id)} · {where(n)}</span>
                          <span className="block truncate text-[11px] text-muted">{caption(n)}</span>
                        </span>
                        {n.all > 0 ? <span className="shrink-0 text-[10px] tabular-nums text-muted">{n.done}/{n.all}</span> : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div className="hidden h-full overflow-auto sm:block">
                <BoardCanvas
                  board={shownBoard}
                  nodes={byId}
                  links={links}
                  nameOf={nameOf}
                  selectedId={selectedId}
                  readOnly={!board}
                  onSelect={setSelectedId}
                  onMove={move}
                  onRemove={removeFrom}
                  onEditPair={(id) => setDialog({ kind: 'pair', id })}
                  onAddToBoard={addTo}
                />
              </div>
            </>
          )}
        </section>

        <aside className={`min-h-0 overflow-hidden rounded-lg border border-hair bg-card ${selectedId ? 'fixed inset-y-0 right-0 z-40 block w-[min(22rem,100vw)] rounded-none lg:static lg:w-80 lg:rounded-lg' : 'hidden w-80 shrink-0 xl:block'}`}>
          <AgentDetail
            node={selected}
            links={links}
            nameOf={nameOf}
            boardName={board ? board.name : null}
            onBoard={!!board && !!selectedId && selectedId in board.agents}
            onBack={() => setSelectedId(null)}
            onSelect={setSelectedId}
            onRename={(id) => setDialog({ kind: 'rename', id })}
            onAdd={addTo}
            onRemove={removeFrom}
            onActed={() => void refresh()}
          />
        </aside>
      </div>

      {dialog?.kind === 'board' ? (
        <BoardDialog
          board={doc.boards.find((b) => b.id === dialog.id) || null}
          onClose={() => setDialog(null)}
          onSave={(v) => {
            if (dialog.id) {
              boards.update((d) => patchBoard(d, dialog.id as string, (b) => ({ ...b, ...v })));
            } else {
              const id = newId('b');
              boards.update((d) => ({ ...d, boards: [...d.boards, { id, ...v, agents: {}, pairs: [] }] }));
              setTab(id);
              setSelectedId(null);
            }
            setDialog(null);
          }}
          onDelete={() => {
            boards.update((d) => ({ ...d, boards: d.boards.filter((b) => b.id !== dialog.id) }));
            setTab(ALL);
            setDialog(null);
          }}
        />
      ) : null}
      {dialog?.kind === 'pair' && board ? (
        <PairDialog
          pair={board.pairs.find((p) => p.id === dialog.id) || null}
          agents={boardAgents}
          nameOf={nameOf}
          onClose={() => setDialog(null)}
          onSave={(v) => {
            boards.update((d) =>
              patchBoard(d, board.id, (b) => ({
                ...b,
                pairs: dialog.id
                  ? b.pairs.map((p) => (p.id === dialog.id ? { ...p, name: v.name, goal: v.goal } : p))
                  : [...b.pairs, { id: newId('p'), ...v }],
              })),
            );
            setDialog(null);
          }}
          onDisband={() => {
            boards.update((d) => patchBoard(d, board.id, (b) => ({ ...b, pairs: b.pairs.filter((p) => p.id !== dialog.id) })));
            setDialog(null);
          }}
        />
      ) : null}
      {dialog?.kind === 'rename' ? (
        <RenameDialog
          current={doc.names[dialog.id] || ''}
          fallback={(() => {
            const n = byId.get(dialog.id);
            return n ? n.label || displayName(n) : 'Agent';
          })()}
          onClose={() => setDialog(null)}
          onSave={(name) => {
            boards.update((d) => {
              const names = { ...d.names };
              if (name) names[dialog.id] = name;
              else delete names[dialog.id];
              return { ...d, names };
            });
            setDialog(null);
          }}
        />
      ) : null}
    </div>
  );
}
