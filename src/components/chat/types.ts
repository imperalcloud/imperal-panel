import type { UINode } from '@/components/declarative/types';

export interface ConfirmationAction {
  function_name: string;
  action_type: 'destructive' | 'write';
  params: Record<string, any>;
  /** Itemized human targets (the WHO), server-resolved titles/emails. */
  items?: string[];
  item_count?: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  /** File Mage: files attached via the composer paperclip (shown as chips). */
  attachments?: { file_id: string; name: string }[];
  // backend mark_confirmation_resolved emits
  // 'pending'/'cancelled'/'expired'/'failed' for type==='confirmation'
  // alongside the generic message statuses; widen the union so
  // ConfirmationCard can read it from message.status without a cast.
  status: 'sent' | 'processing' | 'done' | 'error' | 'pending' | 'cancelled' | 'expired' | 'failed';
  ts?: string;
  type?: MessageType;
  status_text?: string;
  /** Confirmation fields, present when type === 'confirmation' */
  confirmation_id?: string;
  actions?: ConfirmationAction[];
  expires_at?: string;
  app_id?: string;
  /** Backend-rendered, user-language card summary + chrome labels (ICNLI). */
  summary?: string;
  labels?: Record<string, string>;
  /** Task fields, present when type === 'task_promoted' or 'task_failed' */
  task_id?: string;
  message_preview?: string;
  /** Declarative UI block, rendered as interactive widget below message text */
  ui?: UINode;
  /** Grounded next-step suggestion chips (server-emitted, user-language). */
  suggestions?: string[];
  /** The answer's own next steps (backend, after delivery): n = the number the answer gave the step. */
  next_steps?: { n: number | null; label: string; send: string }[];
  /** Total platform credits charged this turn (backend). */
  tokens_charged?: number;
  /** True when the turn ran on the user's own connected model (BYOLLM). */
  byollm?: boolean;
  /** The model that produced the turn (shown for BYOLLM). */
  model?: string;
  /** Total LLM tokens consumed this turn (input+output). */
  llm_tokens?: number;
  /** Total LLM cost (USD) this turn. */
  llm_cost_usd?: number;
  /** Executed-step timeline persisted by the backend (structured records). */
  steps?: StepFact[];
}

/** One executed tool step, structured facts from the backend, NO prose. */
export interface StepFact {
  step_id?: string;
  app_id: string;
  tool: string;
  intent?: 'read' | 'write' | 'destructive';
  ok: boolean;
  duration_ms: number;
  tokens?: number;
  /**
   * Exact ref of this step's drill-down record, when the producer knows it.
   *
   * A chat turn's ref is reconstructable, surface is the panel and the turn
   * is the assistant message this chip hangs under. An automation's is not:
   * it runs with no assistant message (the gateway mints one afterwards) and
   * its step_id is the plan step, shared by every call inside it. Guessing
   * produced a chip whose drawer could only say "Detail unavailable", so the
   * backend hands the real ref over and we use it verbatim.
   */
  detail_ref?: string;
}

export type MessageType = 'response' | 'function_call' | 'automation' | 'notification' | 'confirmation' | 'task_promoted' | 'task_failed';

export const MESSAGE_GROUP_THRESHOLD_MS = 2 * 60 * 1000; // 2 minutes

export const TYPE_BADGES: Record<Exclude<MessageType, 'response'>, { icon: string; label: string; color: string }> = {
  function_call: { icon: '\u26A1', label: 'Function call', color: 'text-purple-400' },
  automation: { icon: '\u2699', label: 'AI Cloud Agent', color: 'text-yellow-400' },
  notification: { icon: '\uD83D\uDD14', label: 'Notification', color: 'text-cyan-400' },
  confirmation: { icon: '\uD83D\uDEE1', label: 'Confirmation', color: 'text-orange-400' },
  task_promoted: { icon: '\uD83D\uDCCB', label: 'Background task', color: 'text-green-400' },
  task_failed: { icon: '\u26A0\uFE0F', label: 'Task failed', color: 'text-red-400' },
};

export const STATUS_ICONS: Record<string, string> = {
  'Deciding...': '\uD83D\uDD0D',
  'Looking for the right tools...': '\uD83D\uDD0D',
  'Composing response...': '\u270D\uFE0F',
};
// Any status_text containing "Working with" gets ⚡
// Fallback for unknown status_text: 💭
export function getStatusIcon(statusText: string): string {
  if (STATUS_ICONS[statusText]) return STATUS_ICONS[statusText];
  if (statusText.includes('Working with')) return '\u26A1';
  return '\uD83D\uDCAD';
}
