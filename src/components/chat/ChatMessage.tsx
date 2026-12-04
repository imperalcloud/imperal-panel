'use client';
import AssistantAvatar from '@/components/AssistantAvatar';
import { useState, useRef, useCallback, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import MarkdownMessage from '@/components/ui/MarkdownMessage';
import MessageToolbar from './MessageToolbar';
import { ConfirmationCard } from './ConfirmationCard';
import SuggestedReplies, { stepsOf } from './SuggestedReplies';
import MessageMetaRow from './MessageMetaRow';
import ActivityChip from './ActivityChip';
import StepDetailDrawer from './StepDetailDrawer';
import Tooltip from './Tooltip';
import { TaskPromotedCard } from './TaskPromotedCard';
import { TaskFailedCard } from './TaskFailedCard';
import { DeclarativeRenderer } from '@/components/declarative/DeclarativeRenderer';
import type { UIAction } from '@/components/declarative/types';
import { ChatMessage as ChatMessageType, TYPE_BADGES } from './types';
import VoiceMessagePlayer from './VoiceMessagePlayer';

const BADGE_HINTS: Record<string, string> = {
  function_call: 'This reply executed an action (function call)',
  automation: 'Sent automatically by an AI Cloud Agent',
  notification: 'Notification',
};

interface Props {
  message: ChatMessageType;
  timezone: string;
  userEmail: string;
  groupPosition: 'first' | 'middle' | 'last' | 'single';
  showAvatar: boolean;
  showTimestamp: boolean;
  assistantAvatar?: string;
  assistantName?: string;
  onEditConfirmation?: () => void;
  /** True only for the newest assistant message (chips render only there). */
  isLast?: boolean;
  /** Send a suggestion as a user message immediately. */
  onSuggestion?: (text: string) => void;
  /** Optional external action handler, called for all UI actions from inline ui blocks */
  onAction?: (action: UIAction) => void;
  /** When true, auto-plays this message once if voice prefs are enabled. Only the
   *  message whose stream just completed this session gets autoPlay=true; history
   *  messages always get false, preventing cacophony on chat reload. */
  autoPlay?: boolean;
}

function formatTime(ts: string | undefined, tz: string): string {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleTimeString('en-US', {
      hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz,
    });
  } catch {
    return '';
  }
}

function getBubbleRadius(role: string, pos: string): string {
  if (pos === 'single') {
    return role === 'user' ? 'rounded-2xl rounded-br-sm' : 'rounded-2xl rounded-bl-sm';
  }
  if (role === 'user') {
    switch (pos) {
      case 'first': return 'rounded-2xl rounded-br-sm';
      case 'middle': return 'rounded-2xl rounded-r-sm';
      case 'last': return 'rounded-2xl rounded-tr-sm';
    }
  } else {
    switch (pos) {
      case 'first': return 'rounded-2xl rounded-bl-sm';
      case 'middle': return 'rounded-2xl rounded-l-sm';
      case 'last': return 'rounded-2xl rounded-tl-sm';
    }
  }
  return 'rounded-2xl';
}

export default function ChatMessageComponent({ message, timezone, userEmail, groupPosition, showAvatar, showTimestamp, assistantAvatar, assistantName, onEditConfirmation, onAction, isLast, onSuggestion, autoPlay = false }: Props) {
  const router = useRouter();
  const [hovered, setHovered] = useState(false);
  const hoverTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [longPressed, setLongPressed] = useState(false);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const messageRef = useRef<HTMLDivElement>(null);

  const [stepRef, setStepRef] = useState<string | null>(null);
  const isUser = message.role === 'user';
  const isAssistant = message.role === 'assistant';
  const isError = message.status === 'error';
  const isConfirmation = message.type === 'confirmation' && !!message.confirmation_id;
  const isTaskPromoted = message.type === 'task_promoted' && !!message.task_id;
  const isTaskFailed = message.type === 'task_failed' && !!message.task_id;
  const isSpecialCard = isConfirmation || isTaskPromoted || isTaskFailed;
  const time = formatTime(message.ts, timezone);
  const showBadge = isAssistant && message.type && message.type !== 'response' && !isSpecialCard && TYPE_BADGES[message.type as keyof typeof TYPE_BADGES];
  const badge = showBadge ? TYPE_BADGES[message.type as keyof typeof TYPE_BADGES] : null;
  const radius = getBubbleRadius(message.role, groupPosition);

  const onTouchStart = useCallback(() => {
    if (!isAssistant) return;
    longPressTimer.current = setTimeout(() => setLongPressed(true), 300);
  }, [isAssistant]);

  const onTouchEnd = useCallback(() => {
    if (longPressTimer.current) clearTimeout(longPressTimer.current);
  }, []);

  useEffect(() => {
    if (!longPressed) return;
    const t = setTimeout(() => setLongPressed(false), 3000);
    return () => clearTimeout(t);
  }, [longPressed]);

  useEffect(() => {
    if (!longPressed) return;
    const handler = (e: TouchEvent) => {
      if (messageRef.current && !messageRef.current.contains(e.target as Node)) {
        setLongPressed(false);
      }
    };
    document.addEventListener('touchstart', handler);
    return () => document.removeEventListener('touchstart', handler);
  }, [longPressed]);

  // Handle actions from inline declarative UI blocks
  const handleInlineAction = useCallback((action: UIAction) => {
    // Delegate to external handler first if provided
    if (onAction) {
      onAction(action);
      return;
    }
    // Built-in fallbacks
    if (action.action === 'call' && action.function && message.app_id) {
      fetch(`/api/extensions/${message.app_id}/call`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ function: action.function, params: action.params || {} }),
      }).catch(() => {});
      return;
    }
    if (action.action === 'navigate' && action.path) {
      router.push(action.path);
      return;
    }
    if (action.action === 'send' && action.message) {
      window.dispatchEvent(
        new CustomEvent('shell:send', { detail: { message: action.message } })
      );
    }
  }, [onAction, message.app_id, router]);

  const gap = groupPosition === 'first' || groupPosition === 'single' ? '' : 'mt-0.5';

  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'} ${gap}`}>
      {/* Assistant avatar area */}
      {isAssistant && (
        <div className="w-8 shrink-0 hidden sm:flex items-end justify-center">
          {showAvatar && (
            <div className="mb-0.5">
              <AssistantAvatar src={assistantAvatar} name={assistantName || 'Webbee'} size={24} />
            </div>
          )}
        </div>
      )}

      <div
        className="flex flex-col max-w-[90vw] sm:max-w-[85vw] md:max-w-[75vw] lg:max-w-2xl min-w-0 relative group"
        onMouseEnter={() => { if (hoverTimeout.current) clearTimeout(hoverTimeout.current); setHovered(true); }}
        onMouseLeave={() => { hoverTimeout.current = setTimeout(() => setHovered(false), 200); }}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
        ref={messageRef}
      >
        {/* Type badge */}
        {badge && (
          <Tooltip text={BADGE_HINTS[message.type as string] || badge.label} side="top">
            <div className={`${badge.color} text-[10px] font-medium mb-0.5 ${isAssistant ? 'ml-1' : ''} cursor-default`}>
              <span>{badge.icon}</span>
              <span className="hidden md:inline ml-1">{badge.label}</span>
            </div>
          </Tooltip>
        )}

        {/* Content */}
        <div className="relative">
          {/* Copy toolbar */}
          {isAssistant && message.status === 'done' && !isSpecialCard && (
            <MessageToolbar content={message.content} visible={hovered || longPressed} />
          )}

          {/* Special cards, no bubble wrapper */}
          {isSpecialCard ? (
            <>
              {isConfirmation && message.confirmation_id && (
                <ConfirmationCard
                  confirmationId={message.confirmation_id}
                  appId={message.app_id || 'unknown'}
                  actions={message.actions || []}
                  expiresAt={message.expires_at || new Date().toISOString()}
                  message={message.content}
                  summary={(message as any).summary}
                  labels={(message as any).labels}
                  initialStatus={message.status}
                  onEdit={onEditConfirmation}
                />
              )}
              {isTaskPromoted && message.task_id && (
                <TaskPromotedCard
                  taskId={message.task_id}
                  messagePreview={message.message_preview || message.content || 'Task running in background...'}
                  appId={message.app_id || ''}
                />
              )}
              {isTaskFailed && message.task_id && (
                <TaskFailedCard
                  taskId={message.task_id}
                  error={message.content || 'Task failed'}
                  appId={message.app_id || ''}
                />
              )}
            </>
          ) : (
            /* Normal bubble */
            <div
              style={{ overflowWrap: 'anywhere' }}
              className={`px-4 py-2.5 text-sm leading-relaxed overflow-hidden break-words ${radius} ${
                isUser
                  ? 'whitespace-pre-wrap bg-blue-600 text-white'
                  : isError
                    ? 'bg-red-950 border border-red-800/50 text-red-300'
                    : 'bg-gray-800 text-gray-200'
              }`}
            >
              {isAssistant ? (
                message.content && message.content.trim()
                  ? <MarkdownMessage content={message.content} />
                  : <span className="text-gray-500 italic">...</span>
              ) : (
                <>
                  {Array.isArray(message.attachments) && message.attachments.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mb-1.5">
                      {message.attachments.map((a, i) => (
                        <span key={a.file_id || i}
                              className="inline-flex items-center gap-1 rounded-md bg-white/15 px-1.5 py-0.5 text-xs text-body/90">
                          <svg className="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>
                          <span className="max-w-[200px] truncate">{a.name}</span>
                        </span>
                      ))}
                    </div>
                  )}
                  {message.content}
                </>
              )}
            </div>
          )}

          {/* Per-message voice player, assistant done messages only */}
          {isAssistant && !isSpecialCard && message.status === 'done' && message.content?.trim() && (
            <VoiceMessagePlayer messageId={String(message.id)} text={message.content} autoPlay={autoPlay} />
          )}

          {/* Inline declarative UI block, rendered below bubble when present */}
          {message.ui && isAssistant && !isSpecialCard && (
            <div className="mt-2 border border-gray-800/50 rounded-lg p-3">
              <DeclarativeRenderer node={message.ui} onAction={handleInlineAction} />
            </div>
          )}

          {/* Persisted activity chip, the turn's executed steps (persisted) */}
          {isAssistant && !isSpecialCard && message.status === 'done' && message.steps?.length ? (
            <>
              <ActivityChip
                steps={message.steps}
                onStepClick={(s) => {
                  // Prefer the ref the producer recorded. An automation step
                  // lives on the "background" surface under the RUN's id, not
                  // under this message, so the chat-turn shape below cannot
                  // address it, that mismatch was the "Detail unavailable"
                  // every automation action showed.
                  const ref = s.detail_ref
                    || (s.step_id ? `web-panel:${String(message.id)}:${s.step_id}` : '');
                  if (ref) setStepRef(ref);
                }}
              />
              <StepDetailDrawer refId={stepRef} onClose={() => setStepRef(null)} />
            </>
          ) : null}

          {/* Per-answer meta: total credits charged + trace (log/Redis correlation) */}
          {!isSpecialCard ? (
            <MessageMetaRow
              byollm={message.byollm}
              model={message.model}
              llmTokens={message.llm_tokens}
              costUsd={message.llm_cost_usd}
              tokensCharged={message.tokens_charged}
              messageId={String(message.id)}
            />
          ) : null}

          {/* Timestamp */}
          {showTimestamp && time && (
            <div className={`text-right mt-1 -mb-0.5 ${
              isUser ? 'text-blue-300/70' : 'text-gray-500'
            } text-[10px] max-[639px]:text-[9px]`}>
              {time}
            </div>
          )}
        </div>

        {/* Quick-reply chips, a SEPARATE user-action zone, distinct from the answer card + meta */}
        {isAssistant && !isSpecialCard && message.status === 'done' && isLast && stepsOf(message).length ? (
          <div className="mt-2">
            <SuggestedReplies
              steps={stepsOf(message)}
              onPick={(t) => onSuggestion?.(t)}
              disabled={!onSuggestion}
            />
          </div>
        ) : null}
      </div>

      {/* User avatar area */}
      {isUser && (
        <div className="w-8 shrink-0 hidden sm:flex items-end justify-center">
          {showAvatar && (
            <div className="w-6 h-6 rounded-full bg-blue-600 flex items-center justify-center text-[10px] font-bold text-white mb-0.5">
              {userEmail.charAt(0).toUpperCase()}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
