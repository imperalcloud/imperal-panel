'use client';

import { useMemo, useRef, useState } from 'react';
import { CARD_H, CARD_W, COLOR_HEX, PAD_X, PAD_Y, type Board, type Pos } from './boards';
import { caption, glyph, where, type AgentLink, type AgentNode, type AgentState } from './types';

// One board: its agents as cards, its pairs as renders, the open threads
// between its agents as lines.
//
// Cards are plain HTML over one SVG layer -- no graph library. A card is
// picked with a click and moved with a drag; the two are told apart by how
// far the pointer travelled, so a slightly shaky click still selects.

const DRAG_AFTER_PX = 5;

const BAR: Record<AgentState, string> = { work: 'bg-primary', wait: 'bg-warning', fail: 'bg-danger', idle: 'bg-raised' };
const STATE: Record<AgentState, string> = { work: 'Working', wait: 'Waiting for you', fail: 'Failed', idle: 'Idle' };

interface Props {
  board: Board;
  nodes: Map<string, AgentNode>;
  links: AgentLink[];
  nameOf: (id: string) => string;
  selectedId: string | null;
  /** The All agents view is laid out by the room, not by the person. */
  readOnly?: boolean;
  onSelect: (id: string) => void;
  onMove: (id: string, pos: Pos) => void;
  onRemove: (id: string) => void;
  onEditPair: (pairId: string) => void;
  onAddToBoard: (id: string) => void;
}

export default function BoardCanvas({ board, nodes, links, nameOf, selectedId, readOnly, onSelect, onMove, onRemove, onEditPair, onAddToBoard }: Props) {
  const [dragging, setDragging] = useState<{ id: string; pos: Pos } | null>(null);
  const start = useRef<{ id: string; px: number; py: number; ox: number; oy: number; moved: boolean } | null>(null);
  const color = COLOR_HEX[board.color];

  const posOf = (id: string): Pos => (dragging && dragging.id === id ? dragging.pos : board.agents[id]);
  const ids = Object.keys(board.agents);

  const size = useMemo(() => {
    let w = 720;
    let h = 420;
    for (const id of ids) {
      const p = dragging && dragging.id === id ? dragging.pos : board.agents[id];
      w = Math.max(w, p.x + CARD_W + PAD_X);
      h = Math.max(h, p.y + CARD_H + PAD_Y);
    }
    return { w, h };
  }, [board.agents, dragging]);

  const onBoard = (id: string) => id in board.agents;
  // Several threads from one agent to another are one line and one chip ("+2"): seven chips on one spot said nothing.
  const inside = useMemo(() => {
    const groups = new Map<string, { head: AgentLink; more: number }>();
    for (const l of links) {
      if (!(l.from in board.agents) || !(l.to in board.agents)) continue;
      const g = groups.get(`${l.from}>${l.to}`);
      if (g) g.more += 1;
      else groups.set(`${l.from}>${l.to}`, { head: l, more: 0 });
    }
    return [...groups.values()];
  }, [links, board.agents]);
  // A thread that leaves the board: the agent on the other end is somewhere else.
  const leaving = links.filter((l) => onBoard(l.from) !== onBoard(l.to));

  const down = (e: React.PointerEvent, id: string) => {
    if (readOnly || e.button !== 0) return;
    const p = board.agents[id];
    start.current = { id, px: e.clientX, py: e.clientY, ox: p.x, oy: p.y, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const s = start.current;
    if (!s) return;
    const dx = e.clientX - s.px;
    const dy = e.clientY - s.py;
    if (!s.moved && Math.abs(dx) + Math.abs(dy) < DRAG_AFTER_PX) return;
    s.moved = true;
    setDragging({ id: s.id, pos: { x: Math.max(8, Math.round(s.ox + dx)), y: Math.max(8, Math.round(s.oy + dy)) } });
  };
  const up = () => {
    const s = start.current;
    start.current = null;
    if (s?.moved && dragging) onMove(dragging.id, dragging.pos);
    setDragging(null);
  };

  return (
    <div className="relative" style={{ width: size.w, height: size.h }}>
      <svg className="pointer-events-none absolute inset-0" width={size.w} height={size.h} aria-hidden="true">
        <defs>
          <marker id={`arrow-${board.id}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M0 0L10 5L0 10z" fill={color} />
          </marker>
        </defs>
        {inside.map(({ head: l }) => {
          const a = posOf(l.from);
          const b = posOf(l.to);
          const right = b.x >= a.x;
          const x1 = right ? a.x + CARD_W : a.x;
          const x2 = right ? b.x - 6 : b.x + CARD_W + 6;
          const y1 = a.y + CARD_H / 2;
          const y2 = b.y + CARD_H / 2;
          const bend = Math.max(40, Math.abs(x2 - x1) / 2) * (right ? 1 : -1);
          const lit = selectedId === l.from || selectedId === l.to;
          return (
            <path
              key={l.id}
              d={`M${x1} ${y1} C${x1 + bend} ${y1},${x2 - bend} ${y2},${x2} ${y2}`}
              fill="none"
              stroke={color}
              strokeWidth={lit ? 2.2 : 1.5}
              strokeDasharray="6 5"
              opacity={lit ? 1 : 0.55}
              markerEnd={`url(#arrow-${board.id})`}
            >
              <animate attributeName="stroke-dashoffset" from="22" to="0" dur="1.2s" repeatCount="indefinite" />
            </path>
          );
        })}
      </svg>

      {board.pairs.map((p) => {
        if (!onBoard(p.a) || !onBoard(p.b)) return null;
        const a = posOf(p.a);
        const b = posOf(p.b);
        const x = Math.min(a.x, b.x) - 14;
        const y = Math.min(a.y, b.y) - 30;
        const w = Math.max(a.x, b.x) + CARD_W + 14 - x;
        const h = Math.max(a.y, b.y) + CARD_H + 14 - y;
        return (
          <div key={p.id} className="absolute rounded-2xl border border-dashed" style={{ left: x, top: y, width: w, height: h, borderColor: `${color}88` }}>
            <button
              type="button"
              onClick={() => onEditPair(p.id)}
              title="Edit this pair"
              className="absolute left-3 top-1.5 flex max-w-[calc(100%-1.5rem)] items-center gap-2 rounded px-1 text-[11px] hover:bg-raised"
            >
              <span className="shrink-0 font-semibold" style={{ color }}>{p.name || 'Pair'}</span>
              {p.goal ? <span className="truncate text-muted">{p.goal}</span> : null}
            </button>
          </div>
        );
      })}

      {/* What two agents are talking about, as a chip in the middle of their line. */}
      {inside.map(({ head: l, more }) => {
        if (!l.about && !more) return null;
        const a = posOf(l.from);
        const b = posOf(l.to);
        // The answer line of the same two agents runs the other way: its chip sits a row lower.
        const lower = l.from > l.to && inside.some((g) => g.head.from === l.to && g.head.to === l.from) ? 22 : 0;
        return (
          <button
            key={`about-${l.id}`}
            type="button"
            onClick={() => onSelect(l.to)}
            title={`${nameOf(l.from)} expects ${l.expects === 'check' ? 'a check' : 'an answer'} from ${nameOf(l.to)}: ${l.about}${more ? ` (and ${more} more open)` : ''}`}
            className="absolute max-w-[180px] -translate-x-1/2 -translate-y-1/2 truncate rounded-full border border-hair bg-card px-2 py-0.5 text-[10px] text-muted hover:text-body"
            style={{ left: (a.x + b.x + CARD_W) / 2, top: (a.y + b.y + CARD_H) / 2 + lower }}
          >
            {l.about || 'thread'}
            {more ? ` +${more}` : ''}
          </button>
        );
      })}

      {ids.map((id) => {
        const n = nodes.get(id);
        const p = posOf(id);
        const sel = id === selectedId;
        const away = leaving.filter((l) => l.from === id || l.to === id);
        if (!n) {
          // The session ended or is older than the room shows: say so, let the person clear it.
          return (
            <div key={id} data-node-id={id} className="absolute flex flex-col justify-center rounded-xl border border-dashed border-hair bg-card px-3 text-xs text-muted" style={{ left: p.x, top: p.y, width: CARD_W, height: CARD_H }}>
              <span className="truncate font-medium text-body">{nameOf(id)}</span>
              <span>No longer active.</span>
              {readOnly ? null : (
                <button type="button" onClick={() => onRemove(id)} className="mt-1 self-start text-[11px] text-primary hover:underline">
                  Remove from board
                </button>
              )}
            </div>
          );
        }
        return (
          <div key={id} className="absolute" style={{ left: p.x, top: p.y, width: CARD_W }}>
            <div
              role="button"
              tabIndex={0}
              aria-pressed={sel}
              data-node-id={id}
              onPointerDown={(e) => down(e, id)}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={up}
              onClick={() => (start.current?.moved ? undefined : onSelect(id))}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect(id))}
              style={{ height: CARD_H, touchAction: readOnly ? 'auto' : 'none' }}
              className={`flex select-none flex-col overflow-hidden rounded-xl border bg-card text-left shadow-sm outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-primary ${
                readOnly ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'
              } ${sel ? 'border-primary shadow-md' : 'border-hair hover:border-primary/40'}`}
            >
              <span className={`h-1 w-full shrink-0 ${BAR[n.state]} ${n.state === 'work' ? 'animate-pulse' : ''}`} />
              <span className="flex min-h-0 flex-1 flex-col px-3 py-2">
                <span className="flex items-center gap-1.5">
                  <span aria-hidden="true">{glyph(n)}</span>
                  <span className="truncate text-[13px] font-semibold text-body">{nameOf(id)}</span>
                </span>
                <span className="truncate text-[10px] text-muted">
                  {where(n)}
                  {n.online === false ? ' · terminal closed' : ''}
                </span>
                <span className="truncate text-[11px] text-muted">{caption(n)}</span>
                <span className="mt-auto flex items-center gap-2">
                  <span className="flex items-center gap-1.5 text-[10px] font-semibold text-body">
                    <span className={`h-1.5 w-1.5 rounded-full ${BAR[n.state]}`} />
                    {STATE[n.state]}
                    {n.state === 'wait' && n.needs > 1 ? ` · ${n.needs}` : ''}
                  </span>
                  {n.all > 0 ? (
                    <span className="ml-auto flex items-center gap-1.5">
                      <span className="h-1 w-14 overflow-hidden rounded-full bg-raised">
                        <span className="block h-full rounded-full bg-success" style={{ width: `${Math.min(100, (n.done / n.all) * 100)}%` }} />
                      </span>
                      <span className="text-[10px] tabular-nums text-muted">{n.done}/{n.all}</span>
                    </span>
                  ) : null}
                </span>
              </span>
            </div>
            {away.length > 0 ? (
              <div className="mt-1 flex flex-wrap gap-1">
                {away.slice(0, 2).map((l) => {
                  const other = l.from === id ? l.to : l.from;
                  return (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => onAddToBoard(other)}
                      title={`${l.from === id ? 'Waits for' : 'Owes'} ${l.expects === 'check' ? 'a check' : 'an answer'}${l.about ? `: ${l.about}` : ''}. Click to bring ${nameOf(other)} onto this board.`}
                      className="max-w-full truncate rounded-full border border-dashed border-hair bg-card px-2 py-0.5 text-[10px] text-muted hover:text-body"
                    >
                      {l.from === id ? '→' : '←'} {nameOf(other)} +
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
