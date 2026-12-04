'use client';
import type { ToolCallView } from '@/hooks/use-chat-stream';
import { stepLabel } from '@/lib/step-label';
import Tooltip from './Tooltip';

// Language-neutral intent glyphs (no prose → no language concern).
export const INTENT_ICON: Record<string, string> = { read: '🔍', write: '✍️', destructive: '🗑️' };
const INTENT_VERB: Record<string, string> = { read: 'Read', write: 'Write', destructive: 'Delete' };

// v2 structured facts -> a compact label ("3 tasks"). The backend emits
// {count, entity_kind}; the CLIENT owns plurality/wording (ICNLI facts-only).
function factLabel(f: NonNullable<ToolCallView['summaryFacts']>): string {
  if (typeof f.count !== 'number') return '';
  const kind = (f.entity_kind || '').trim();
  if (!kind) return String(f.count);
  const word = f.count === 1 || kind.endsWith('s') ? kind : `${kind}s`;
  return `${f.count} ${word}`;
}

export function Spinner() {
  return (
    <svg className="w-3 h-3 text-blue-400 animate-spin shrink-0" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );
}

function stepHint(s: ToolCallView): string {
  const verb = INTENT_VERB[s.intent] || 'Action';
  const target = s.app_id ? `${s.app_id}.${s.tool || '?'}` : (s.tool || '?');
  const running = s.ok === undefined;
  const status = running
    ? 'running…'
    : s.ok
      ? `done${s.duration_ms ? ` in ${(s.duration_ms / 1000).toFixed(1)}s` : ''}`
      : 'failed';
  const price = (s.price ?? 0) > 0 ? ` · ${s.price} tok charged` : '';
  return `${verb} · ${target}, ${status}${price}`;
}

/**
 * Live A→Z action flow rendered inside the typing area while a turn streams.
 * One row per tool: a hover-hinted intent glyph + neutral app·tool label +
 * spinner→✓/✗ + duration + per-step charge. Collapses when the turn ends.
 */
export default function ActivityFlow({ steps, phase }: { steps: ToolCallView[]; phase: string | null }) {
  if (steps.length === 0) {
    if (!phase) return null;
    return <span className="text-sm text-gray-400">{phase}</span>;
  }
  return (
    <div className="flex flex-col gap-1 min-w-0">
      {steps.map((s) => {
        const running = s.ok === undefined;
        return (
          <div key={s.call_id} className="flex items-center gap-2 text-[13px] text-gray-400 min-w-0">
            <Tooltip text={stepHint(s)} side="top">
              <span className="shrink-0 cursor-default">{INTENT_ICON[s.intent] || '⚡'}</span>
            </Tooltip>
            <span className="truncate">{stepLabel(s)}</span>
            {running ? (
              <Spinner />
            ) : s.ok ? (
              <span className="text-green-400 shrink-0 tabular-nums">
                ✓{s.duration_ms ? ` ${(s.duration_ms / 1000).toFixed(1)}s` : ''}
              </span>
            ) : (
              <span className="text-red-400 shrink-0">✗</span>
            )}
            {(s.price ?? 0) > 0 && (
              <span className="text-zinc-500 shrink-0 tabular-nums">· {s.price} tok</span>
            )}
            {s.summaryFacts && factLabel(s.summaryFacts) && (
              <span className="text-zinc-400 shrink-0 truncate">· {factLabel(s.summaryFacts)}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}
