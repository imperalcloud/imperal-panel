'use client';
import { useState } from 'react';
import type { StepFact } from './types';
import type { ToolCallView } from '@/hooks/use-chat-stream';
import ActivityFlow from './ActivityFlow';

function toView(s: StepFact, i: number): ToolCallView {
  return {
    call_id: s.step_id || String(i),
    app_id: s.app_id,
    tool: s.tool,
    intent: (s.intent as ToolCallView['intent']) || 'read',
    ok: s.ok,
    duration_ms: s.duration_ms,
  };
}

/**
 * Collapsed activity chip on a delivered assistant message (persisted §3.4.5):
 * «⚡ N actions · X.Xs ▸» → click expands the persisted step timeline.
 * Steps survive reload (backend persists them on the message record).
 */
export default function ActivityChip({ steps, onStepClick }: {
  steps: StepFact[];
  onStepClick?: (step: StepFact) => void;
}) {
  const [open, setOpen] = useState(false);
  if (!steps.length) return null;
  const totalS = steps.reduce((a, s) => a + (s.duration_ms || 0), 0) / 1000;
  return (
    <div className="mt-1.5">
      <button
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1 text-[11px] text-gray-500 hover:text-gray-300 transition-colors"
      >
        <span>⚡ {steps.length} action{steps.length === 1 ? '' : 's'} · {totalS.toFixed(1)}s</span>
        <span className={`transition-transform ${open ? 'rotate-90' : ''}`}>▸</span>
      </button>
      {open && (
        <div className="mt-1 pl-2 border-l border-gray-800 flex flex-col gap-0.5">
          {steps.map((s, i) => (
            <div
              key={s.step_id || i}
              className={onStepClick ? 'cursor-pointer hover:bg-gray-800/40 rounded px-1 -mx-1' : undefined}
              onClick={onStepClick ? () => onStepClick(s) : undefined}
            >
              <ActivityFlow steps={[toView(s, i)]} phase={null} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
