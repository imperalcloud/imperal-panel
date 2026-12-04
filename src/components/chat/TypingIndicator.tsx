'use client';
import { useState, useEffect, useRef } from 'react';
import { getStatusIcon } from './types';
import AssistantAvatar from '@/components/AssistantAvatar';
import LiveActivityTimeline from './LiveActivityTimeline';
import type { ToolCallView } from '@/hooks/use-chat-stream';

interface Props {
  assistantName: string;
  statusText?: string | null;
  visible: boolean;
  avatarSrc?: string;
  /** Live action flow for the current turn (from the per-message stream). */
  steps?: ToolCallView[];
  /** Latest backend status phase fact, if any. */
  phase?: string | null;
  /** LLM-authored interstitial prose (progress event), if any. */
  progressText?: string | null;
  /** Native model reasoning (thinking events), if any -- display only. */
  thinkingText?: string | null;
}

const PHASE_TITLES: Record<string, string> = {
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

export default function TypingIndicator({ assistantName, statusText, visible, avatarSrc, steps, phase, progressText, thinkingText }: Props) {
  // Check if a tool step is currently executing in the workflow
  const runningStep = steps?.find(s => s.ok === undefined);
  const runningStepLabel = runningStep
    ? `Running ${runningStep.app_id ? `${runningStep.app_id}.${runningStep.tool || 'action'}` : (runningStep.tool || 'action')}...`
    : null;

  // Extract latest dynamic thinking line if present
  const cleanThinking = (thinkingText ?? '').trim();
  const lastThinkingLine = cleanThinking
    ? cleanThinking.split('\n').map(l => l.trim()).filter(Boolean).slice(-1)[0] || cleanThinking
    : '';

  // Priority for the inline status text (replaces static "Thinking..."):
  // 1. Currently running tool step (e.g. "Running mail.search...")
  // 2. Latest dynamic model thought (e.g. "Thinking: ...")
  // 3. Interstitial progress text
  // 4. Backend workflow phase fact
  // 5. Default statusText or 'Thinking...'
  const targetText =
    runningStepLabel ||
    (lastThinkingLine ? (lastThinkingLine.toLowerCase().startsWith('thinking') ? lastThinkingLine : `Thinking: ${lastThinkingLine}`) : null) ||
    progressText ||
    (phase ? (PHASE_TITLES[phase] || phase) : null) ||
    statusText ||
    'Thinking...';

  const [displayText, setDisplayText] = useState(targetText);
  const [animState, setAnimState] = useState<'in' | 'out' | 'idle'>('idle');
  const prevTextRef = useRef(targetText);

  // Animate text transitions (in-place status line update)
  useEffect(() => {
    if (targetText === prevTextRef.current) return;
    setAnimState('out');
    const timer = setTimeout(() => {
      setDisplayText(targetText);
      prevTextRef.current = targetText;
      setAnimState('in');
      const resetTimer = setTimeout(() => setAnimState('idle'), 200);
      return () => clearTimeout(resetTimer);
    }, 150);
    return () => clearTimeout(timer);
  }, [targetText]);

  if (!visible) return null;

  const hasSteps = !!(steps && steps.length > 0);
  const icon = getStatusIcon(displayText);

  return (
    <div
      className="flex items-start gap-2.5 px-2 py-2"
      style={{ animation: 'indicator-appear 300ms ease-out' }}
    >
      {/* Assistant avatar */}
      <div className="shrink-0 mt-0.5">
        <AssistantAvatar src={avatarSrc} name={assistantName} size={24} />
      </div>

      <div className="flex flex-col gap-1 min-w-0">
        {/* Name + (when no live flow) animated status line */}
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-sm text-gray-300 font-medium shrink-0">{assistantName}</span>
          <span className="text-gray-600 text-sm">&mdash;</span>
          <span
            className="text-sm text-gray-400 truncate"
            style={{
              animation: animState === 'out'
                ? 'status-fade-out 150ms ease-out forwards'
                : animState === 'in'
                  ? 'status-fade-in 200ms ease-in-out forwards'
                  : 'none',
            }}
          >
            <span className="mr-1.5">{icon}</span>
            {displayText}
          </span>
          <span className="inline-flex gap-0.5 ml-0.5 shrink-0">
            {[0, 150, 300].map(d => (
              <span
                key={d}
                className="w-1 h-1 bg-blue-400 rounded-full"
                style={{ animation: `bounce-dot 600ms ease-in-out ${d}ms infinite` }}
              />
            ))}
          </span>
        </div>

        {/* Live A→Z action flow (tool steps from the per-message stream) */}
        {hasSteps && (
          <div className="pt-0.5">
            <LiveActivityTimeline steps={steps ?? []} phase={null} progressText={null} thinkingText={null} />
          </div>
        )}
      </div>
    </div>
  );
}
