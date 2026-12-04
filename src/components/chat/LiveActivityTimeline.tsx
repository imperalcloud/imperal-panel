'use client';
import type { ToolCallView } from '@/hooks/use-chat-stream';
import AppIcon from '@/components/AppIcon';
import { stepLabel } from '@/lib/step-label';
import Tooltip from './Tooltip';
import { INTENT_ICON, Spinner } from './ActivityFlow';

// Renderer-owned presentation of backend phase FACTS (ICNLI: the backend
// emits {phase}; the label ladder lives client-side, like step-label.ts).
const PHASE_LABELS: Record<string, string> = {
  classify: 'Deciding next step...',
  context: 'Loading workspace context...',
  brain: 'Thinking...',
  render: 'Composing response...',
  'Processing...': 'Analyzing request...',
  'Waiting for confirmation...': 'Waiting for confirmation...',
  'Waiting for chain confirmation...': 'Waiting for chain confirmation...',
  'Executing confirmed action...': 'Executing action...',
  'Composing response...': 'Composing response...',
};

/**
 * persisted live activity card (spec §3.4.4): the per-turn step timeline
 * AppIcon (shared icon renderer) + language-neutral step label + spinner →
 * ✓ duration · per-step charge, with the current status/progress line at
 * the bottom. progressText is the ONLY prose (LLM-authored).
 */
export default function LiveActivityTimeline({ steps, phase, progressText, thinkingText }: {
  steps: ToolCallView[];
  phase: string | null;
  progressText: string | null;
  /** Native model reasoning (reasoning stream) -- display only. */
  thinkingText?: string | null;
}) {
  const bottomLine = progressText || (phase ? (PHASE_LABELS[phase] ?? phase) : null);
  const _thinking = (thinkingText ?? '').trim();
  const lastThinkingLine = _thinking
    ? _thinking.split('\n').map(l => l.trim()).filter(Boolean).slice(-1)[0] || _thinking
    : '';

  if (steps.length === 0 && !bottomLine && !_thinking) return null;
  return (
    <div className="flex flex-col gap-1 min-w-0">
      {steps.map((s) => {
        const running = s.ok === undefined;
        return (
          <div key={s.call_id} className="flex items-center gap-2 text-[13px] text-gray-400 min-w-0">
            {s.app_id ? (
              <AppIcon appId={s.app_id} className="w-4 h-4 rounded shrink-0" />
            ) : (
              <Tooltip text={s.intent} side="top">
                <span className="shrink-0 cursor-default">{INTENT_ICON[s.intent] || '⚡'}</span>
              </Tooltip>
            )}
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
          </div>
        );
      })}
      {lastThinkingLine && (
        <div
          className="text-[13px] text-gray-400 truncate min-w-0 flex items-center gap-1.5"
          title={_thinking}
        >
          <span className="shrink-0">💭</span>
          <span className="truncate italic">{lastThinkingLine}</span>
        </div>
      )}
      {bottomLine && !lastThinkingLine && (
        <div className={`text-[13px] text-gray-400 truncate ${progressText ? 'italic' : ''}`}>
          {bottomLine}
        </div>
      )}
    </div>
  );
}
