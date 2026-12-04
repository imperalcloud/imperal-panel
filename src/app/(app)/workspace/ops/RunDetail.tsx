'use client';

import ActivityFlow from '@/components/chat/ActivityFlow';
import type { TurnRun } from './types';
import { formatMs, timeAgo } from './types';

// The right pane: one run, opened.
//
// The steps are rendered by ActivityFlow -- the SAME component the chat uses.
// That is deliberate: a step must look and read identically wherever you meet
// it, and a second renderer is a second definition of "what a step is" that
// will drift within a month.

interface Props {
  run: TurnRun | null;
  onBack: () => void;
}

export default function RunDetail({ run, onBack }: Props) {
  if (!run) {
    return (
      <div className="flex h-full items-center justify-center px-6 text-center text-sm text-subtle">
        Pick a run to see every step it took.
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <header className="flex items-center gap-2 border-b border-hair px-4 py-3">
        {/* Back exists on every screen size, not just mobile: it is the way
            out of a detail view, and hiding it on desktop means the only way
            back is the browser button. */}
        <button
          type="button"
          onClick={onBack}
          className="-ml-1 flex shrink-0 items-center gap-1 rounded px-1.5 py-1 text-xs text-muted transition-colors hover:bg-raised hover:text-body"
          aria-label="Back to runs"
        >
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          Back
        </button>

        <div className="min-w-0">
          <div className="truncate text-sm text-body">
            {run.steps.length} {run.steps.length === 1 ? 'step' : 'steps'}
            {run.failed > 0 ? (
              <span className="text-danger"> · {run.failed} failed</span>
            ) : null}
          </div>
          <div className="truncate text-[11px] text-subtle">
            {timeAgo(run.endedAt)} · {formatMs(run.totalMs)} of tool time
          </div>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        <ActivityFlow steps={run.steps} phase={null} />
      </div>
    </div>
  );
}
