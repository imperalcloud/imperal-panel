'use client';

import type { TurnRun } from './types';
import { formatMs, timeAgo } from './types';

// The left pane: what ran, newest first.
//
// A run is one turn -- everything Webbee did in answer to one thing you said.
// The row has to answer three questions without being opened: when, how big,
// and did any of it fail. Anything more belongs in the detail pane.

interface Props {
  runs: TurnRun[];
  selectedRef: string | null;
  onSelect: (ref: string) => void;
  loading: boolean;
}

function Dot({ failed }: { failed: number }) {
  const cls = failed > 0 ? 'bg-danger' : 'bg-success';
  return <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${cls}`} />;
}

export default function RunList({ runs, selectedRef, onSelect, loading }: Props) {
  if (!loading && runs.length === 0) {
    return (
      <div className="px-3 py-6 text-center text-xs text-subtle">
        Nothing has run yet.
        <br />
        Ask Webbee to do something and it shows up here.
      </div>
    );
  }

  return (
    <ul className="flex flex-col">
      {runs.map((r) => {
        const active = r.ref === selectedRef;
        return (
          <li key={r.ref}>
            <button
              type="button"
              onClick={() => onSelect(r.ref)}
              aria-current={active ? 'true' : undefined}
              className={`w-full border-b border-hair px-3 py-2.5 text-left transition-colors last:border-b-0 ${
                active ? 'bg-raised' : 'hover:bg-raised'
              }`}
            >
              <div className="flex items-center gap-2">
                <Dot failed={r.failed} />
                <span className="truncate text-[13px] text-body">
                  {r.steps.length} {r.steps.length === 1 ? 'step' : 'steps'}
                  {r.failed > 0 ? ` · ${r.failed} failed` : ''}
                </span>
                <span className="ml-auto shrink-0 text-[11px] tabular-nums text-subtle">
                  {timeAgo(r.endedAt)}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-2 pl-3.5">
                <span className="truncate text-[11px] text-subtle">
                  {r.steps
                    .slice(0, 3)
                    .map((s) => s.app_id || s.tool || '?')
                    .filter((v, i, a) => a.indexOf(v) === i)
                    .join(' · ')}
                  {r.steps.length > 3 ? ' …' : ''}
                </span>
                <span className="ml-auto shrink-0 text-[11px] tabular-nums text-subtle">
                  {formatMs(r.totalMs)}
                </span>
              </div>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
