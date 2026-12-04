'use client';

import AgentActions from './AgentActions';
import { ago, caption, glyph, where, STATE_LABEL, type AgentLink, type AgentNode } from './types';

// The side panel of one agent: what it is doing, what it needs from you, who
// it is talking to, and where it stands on your boards.
//
// What you can do to it (answer, hand it a task, stop it) is AgentActions.

interface Props {
  node: AgentNode | null;
  links: AgentLink[];
  nameOf: (id: string) => string;
  /** Null in the All agents view. */
  boardName: string | null;
  onBoard: boolean;
  onBack: () => void;
  onSelect: (id: string) => void;
  onRename: (id: string) => void;
  onAdd: (id: string) => void;
  onRemove: (id: string) => void;
  /** Something was done to the agent: read the room again. */
  onActed: () => void;
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3 py-1 text-xs">
      <span className="w-20 shrink-0 text-muted">{k}</span>
      <span className="min-w-0 flex-1 break-words text-body">{children}</span>
    </div>
  );
}

export default function AgentDetail({ node, links, nameOf, boardName, onBoard, onBack, onSelect, onRename, onAdd, onRemove, onActed }: Props) {
  if (!node) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-xs text-muted">
        Pick an agent to see what it is doing and what it needs from you.
      </div>
    );
  }
  const asks = links.filter((l) => l.from === node.id);
  const owes = links.filter((l) => l.to === node.id);
  const dot = node.state === 'wait' ? 'bg-warning' : node.state === 'fail' ? 'bg-danger' : node.state === 'work' ? 'bg-primary' : 'bg-raised';

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <header className="flex items-start gap-2 border-b border-hair px-4 py-3">
        <button type="button" onClick={onBack} className="-ml-1 h-8 w-8 shrink-0 rounded text-muted hover:bg-raised hover:text-body lg:hidden" aria-label="Close">
          ←
        </button>
        <span className="text-lg leading-none" aria-hidden="true">{glyph(node)}</span>
        <div className="min-w-0 flex-1">
          <button type="button" onClick={() => onRename(node.id)} title="Rename" className="group flex max-w-full items-center gap-1.5 text-left">
            <h2 className="truncate text-sm font-semibold text-body">{nameOf(node.id)}</h2>
            <span className="shrink-0 text-xs text-muted group-hover:text-primary" aria-hidden="true">✎</span>
          </button>
          <p className="truncate text-[11px] text-muted">{where(node)}</p>
        </div>
        <span className="flex shrink-0 items-center gap-1.5 text-[11px] font-semibold text-body">
          <span className={`h-2 w-2 rounded-full ${dot}`} />
          {STATE_LABEL[node.state]}
        </span>
      </header>

      {node.state === 'wait' && node.need ? (
        <div className="mx-4 mt-3 rounded-lg border border-warning bg-warning/10 px-3 py-2 text-xs text-body">
          <p className="mb-0.5 font-semibold text-body">It needs you{node.needs > 1 ? ` · ${node.needs} things` : ''}</p>
          {node.need}
        </div>
      ) : null}
      {node.state === 'fail' && node.error ? (
        <div className="mx-4 mt-3 rounded-lg border border-danger bg-card px-3 py-2 text-xs text-body">
          <p className="mb-0.5 font-semibold text-danger">It failed</p>
          {node.error}
        </div>
      ) : null}

      <div className="px-4 py-3">
        <Row k="Doing">{caption(node)}</Row>
        {node.task && node.task !== caption(node) ? <Row k="Task">{node.task}</Row> : null}
        {node.all > 0 ? (
          <Row k="Plan">
            <span className="flex items-center gap-2">
              <span className="h-1.5 w-28 overflow-hidden rounded-full bg-raised">
                <span className="block h-full rounded-full bg-success" style={{ width: `${Math.min(100, (node.done / node.all) * 100)}%` }} />
              </span>
              <span className="tabular-nums text-muted">{node.done} of {node.all} proven</span>
            </span>
          </Row>
        ) : null}
        {node.mode ? <Row k="Mode">{node.mode}</Row> : null}
        {typeof node.online === 'boolean' ? <Row k="Terminal">{node.online ? 'open' : 'closed'}</Row> : null}
        {node.movedAt ? <Row k="Last moved">{ago(node.movedAt)}</Row> : null}
      </div>

      {asks.length + owes.length > 0 ? (
        <div className="border-t border-hair px-4 py-3">
          <h3 className="mb-1 text-[11px] font-medium uppercase tracking-wide text-muted">Open threads</h3>
          {owes.map((l) => (
            <button key={l.id} type="button" onClick={() => onSelect(l.from)} className="block w-full rounded px-2 py-1.5 text-left text-xs hover:bg-raised">
              <span className="font-medium text-body">Owes {l.expects === 'check' ? 'a check' : 'an answer'}</span>
              <span className="text-muted"> to {nameOf(l.from)}</span>
              {l.about ? <span className="block truncate text-muted">{l.about}</span> : null}
            </button>
          ))}
          {asks.map((l) => (
            <button key={l.id} type="button" onClick={() => onSelect(l.to)} className="block w-full rounded px-2 py-1.5 text-left text-xs hover:bg-raised">
              <span className="font-medium text-body">Waits for {l.expects === 'check' ? 'a check' : 'an answer'}</span>
              <span className="text-muted"> from {nameOf(l.to)}</span>
              {l.about ? <span className="block truncate text-muted">{l.about}</span> : null}
            </button>
          ))}
        </div>
      ) : null}

      <AgentActions node={node} onDone={onActed} />

      {boardName ? (
        <div className="mt-auto border-t border-hair px-4 py-3">
          {onBoard ? (
            <button type="button" onClick={() => onRemove(node.id)} className="rounded-lg border border-hair px-3 py-2 text-xs text-body hover:bg-raised">
              Remove from {boardName}
            </button>
          ) : (
            <button type="button" onClick={() => onAdd(node.id)} className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white hover:bg-primary-hover">
              Add to {boardName}
            </button>
          )}
          <p className="mt-2 text-[11px] text-muted">Removing only takes it off this board. The agent keeps working.</p>
        </div>
      ) : null}
    </div>
  );
}
