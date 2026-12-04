'use client';

import { useMemo, useState } from 'react';
import { caption, glyph, where, STATES, type AgentNode, type AgentState } from './types';

// The bench: every agent you have, to put on a board with one click.
//
// With thirty sessions a plain list is a wall, so it can be searched and
// narrowed to what is alive. An agent already on this board is marked, not
// greyed out -- clicking it takes you to its card.

const DOT: Record<AgentState, string> = { work: 'bg-primary', wait: 'bg-warning', fail: 'bg-danger', idle: 'bg-raised' };

type Filter = 'active' | 'all' | 'automations';

interface Props {
  nodes: AgentNode[];
  onBoard: (id: string) => boolean;
  nameOf: (id: string) => string;
  canAdd: boolean;
  onAdd: (id: string) => void;
  onFocus: (id: string) => void;
}

export default function Bench({ nodes, onBoard, nameOf, canAdd, onAdd, onFocus }: Props) {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('active');

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const dayAgo = Date.now() / 1000 - 86400;
    return STATES.flatMap((s) => nodes.filter((n) => n.state === s)).filter((n) => {
      if (filter === 'automations' && n.kind !== 'automation') return false;
      if (filter === 'active' && n.state === 'idle' && n.movedAt < dayAgo && !n.online) return false;
      if (!needle) return true;
      return `${nameOf(n.id)} ${caption(n)} ${where(n)} ${n.project}`.toLowerCase().includes(needle);
    });
  }, [nodes, q, filter, nameOf]);

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-hair p-3">
        <h2 className="mb-2 text-[11px] font-medium uppercase tracking-wide text-muted">All your agents</h2>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by name, task, project"
          aria-label="Search agents"
          className="w-full rounded border border-hair bg-raised px-2 py-1.5 text-xs text-body placeholder:text-muted focus:border-primary focus:outline-none"
        />
        <div className="mt-2 flex gap-1">
          {(['active', 'all', 'automations'] as Filter[]).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`min-h-11 rounded px-3 text-[11px] lg:min-h-0 lg:px-2 lg:py-1 ${filter === f ? 'bg-raised text-body' : 'text-muted hover:text-body'}`}
            >
              {f === 'active' ? 'Active' : f === 'all' ? 'All' : 'Automations'}
            </button>
          ))}
        </div>
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto p-2">
        {shown.length === 0 ? <li className="p-3 text-xs text-muted">Nothing matches.</li> : null}
        {shown.map((n) => {
          const here = onBoard(n.id);
          return (
            <li key={n.id} className="mb-1 flex items-center gap-2 rounded-lg border border-hair bg-card px-2 py-1.5">
              <span className={`h-2 w-2 shrink-0 rounded-full ${DOT[n.state]}`} />
              <span aria-hidden="true">{glyph(n)}</span>
              <button type="button" onClick={() => onFocus(n.id)} className="min-w-0 flex-1 text-left">
                <span className="block truncate text-xs font-medium text-body">{nameOf(n.id)}</span>
                <span className="block truncate text-[10px] text-muted">{where(n)} · {caption(n)}</span>
              </button>
              {here ? (
                <span className="shrink-0 rounded bg-raised px-1.5 py-0.5 text-[10px] text-muted">on board</span>
              ) : canAdd ? (
                <button
                  type="button"
                  onClick={() => onAdd(n.id)}
                  aria-label={`Add ${nameOf(n.id)} to this board`}
                  className="h-11 w-11 shrink-0 rounded border border-hair text-sm text-body hover:border-primary hover:text-primary lg:h-7 lg:w-7"
                >
                  +
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
