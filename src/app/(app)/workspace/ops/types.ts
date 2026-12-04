// Shapes the Ops room reads. Every one of them already exists on the wire --
// this file names them, it does not invent them.
//
// Deliberately NOT re-declaring TaskData / ProcessData / ToolCallView: those
// belong to the components that render them (TaskCard, ProcessCard,
// ActivityFlow). A second copy here is how two views of the same run start
// disagreeing about what "failed" means.

import type { ToolCallView } from '@/hooks/use-chat-stream';

/** One tool step as the activity index stores it (backend vocabulary). */
export interface IndexedStep {
  step_id: string;
  app_id?: string;
  tool?: string;
  intent?: string;
  ok?: boolean;
  duration_ms?: number;
  price?: number;
  ts_ms?: number;
}

/** GET /api/activity/turns/<ref> */
export interface TurnIndex {
  ref?: string;
  steps?: IndexedStep[];
}

/** GET /api/activity/recent */
export interface RecentTurns {
  turns?: string[];
}

/**
 * A turn as the room shows it: the reference, when it ended, and its steps
 * already mapped into the vocabulary ActivityFlow speaks.
 */
export interface TurnRun {
  ref: string;
  endedAt: number;
  steps: ToolCallView[];
  failed: number;
  totalMs: number;
}

/** The backend's own intent set; anything else degrades to a read. */
const INTENTS = new Set(['read', 'write', 'destructive']);

export function toToolCallView(s: IndexedStep): ToolCallView {
  const intent = s.intent && INTENTS.has(s.intent) ? s.intent : 'read';
  return {
    call_id: s.step_id,
    app_id: s.app_id || '',
    tool: s.tool || '',
    intent: intent as ToolCallView['intent'],
    ok: s.ok,
    duration_ms: s.duration_ms,
    price: s.price,
  };
}

/** Fold a raw turn index into what the list and the detail pane both need. */
export function toTurnRun(ref: string, idx: TurnIndex): TurnRun | null {
  const raw = idx?.steps;
  if (!raw || raw.length === 0) return null;
  const steps = raw.map(toToolCallView);
  return {
    ref,
    endedAt: raw[raw.length - 1]?.ts_ms || Date.now(),
    steps,
    failed: steps.filter((s) => s.ok === false).length,
    totalMs: steps.reduce((n, s) => n + (s.duration_ms || 0), 0),
  };
}

/** "3m 20s ago" — same vocabulary the task/process cards already use. */
export function timeAgo(tsMs: number): string {
  const ms = tsMs < 1e12 ? tsMs * 1000 : tsMs;
  const diff = Math.floor((Date.now() - ms) / 1000);
  if (diff < 0) return 'just now';
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export function formatMs(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  const m = Math.floor(ms / 60000);
  const s = Math.round((ms % 60000) / 1000);
  return `${m}m ${s}s`;
}
