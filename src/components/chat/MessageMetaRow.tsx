'use client';
import { useState, useCallback } from 'react';
import Tooltip from './Tooltip';
import CreditsIcon from '@/components/CreditsIcon';

interface Props {
  /** True when this turn ran on the user's own connected model (BYOLLM). */
  byollm?: boolean;
  /** The model that produced this turn (shown for BYOLLM). */
  model?: string;
  /** Total LLM tokens consumed this turn (input+output). */
  llmTokens?: number;
  /** Total LLM cost in USD this turn, received but intentionally NOT rendered (real price kept hidden). */
  costUsd?: number;
  /** Platform credits charged this turn (credit-economy balance). */
  tokensCharged?: number;
  /** Canonical message id (Phase 4 anchor), click to copy; future features anchor on it. */
  messageId?: string;
}

const SVG = 'w-3 h-3 shrink-0';

function CpuIcon() {
  return (
    <svg className={SVG} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4" y="4" width="16" height="16" rx="2" /><rect x="9" y="9" width="6" height="6" />
      <path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3" />
    </svg>
  );
}
function CoinsIcon() {
  return (
    <svg className={SVG} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="8" cy="8" r="6" /><path d="M18.09 10.37A6 6 0 1 1 10.34 18" /><path d="M7 6h1v4" /><path d="m16.71 13.88.7.71-2.82 2.82" />
    </svg>
  );
}
function HashIcon() {
  return (
    <svg className={SVG} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="4" y1="9" x2="20" y2="9" /><line x1="4" y1="15" x2="20" y2="15" /><line x1="10" y1="3" x2="8" y2="21" /><line x1="16" y1="3" x2="14" y2="21" />
    </svg>
  );
}

/**
 * Elegant per-answer meta strip: [your model · BYOLLM] · LLM tokens ·
 * platform credits · message id. Every item carries a proper hover hint.
 * Delivered WITH the answer (rides the message record) so it renders live +
 * on reload. The LLM USD cost is intentionally NOT shown (real price hidden).
 */
export default function MessageMetaRow({ byollm, model, llmTokens, tokensCharged, messageId }: Props) {
  const [copied, setCopied] = useState(false);
  const idHandle = messageId;
  const copy = useCallback(() => {
    if (!idHandle) return;
    navigator.clipboard.writeText(idHandle).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }, [idHandle]);

  const hasLlm = (llmTokens ?? 0) > 0;
  const hasCharged = (tokensCharged ?? 0) > 0;
  if (!byollm && !hasLlm && !hasCharged && !idHandle) return null;

  return (
    <div className="flex items-center flex-wrap gap-x-3 gap-y-1 mt-1.5 text-[10px] text-zinc-500/80 hover:text-zinc-400 transition-colors">
      {byollm && (
        <Tooltip text={`Running on your own connected model (BYOLLM)${model ? ` · ${model}` : ''}`} side="top">
          <span className="inline-flex items-center gap-1 text-emerald-400/90 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-px cursor-default">
            <CpuIcon />{model || 'your model'}
          </span>
        </Tooltip>
      )}
      {hasLlm && (
        <Tooltip text="LLM tokens used this turn (input + output)" side="top">
          <span className="inline-flex items-center gap-1 tabular-nums cursor-default">
            <CoinsIcon />{(llmTokens as number).toLocaleString('en-US')}
          </span>
        </Tooltip>
      )}
      {hasCharged && (
        <Tooltip text="Platform credits charged to your balance" side="top">
          <span className="inline-flex items-center gap-1 tabular-nums text-amber-500/70 cursor-default">
            <CreditsIcon className={SVG} />{(tokensCharged as number).toLocaleString('en-US')}
          </span>
        </Tooltip>
      )}
      {idHandle && (
        <Tooltip text={copied ? 'Copied!' : 'Message ID, click to copy (use it to refer back to this message)'} side="top">
          <button
            type="button"
            onClick={copy}
            className="inline-flex items-center gap-1 font-mono rounded px-1 -mx-1 hover:bg-zinc-800/60 hover:text-zinc-300 transition-colors"
          >
            <HashIcon />{copied ? 'copied' : (idHandle.length > 10 ? idHandle.slice(0, 8) + '…' : idHandle)}
          </button>
        </Tooltip>
      )}
    </div>
  );
}
