'use client';
import { useSyncExternalStore } from 'react';
import type { ToolCallView } from '@/hooks/use-chat-stream';

export interface TurnRecord {
  endedAt: number;
  steps: ToolCallView[];
  /** Stable identity for dedup (e.g. `web-panel:{msg_id}`); optional for foreground turns. */
  key?: string;
}

export interface TurnActivity {
  active: boolean;
  steps: ToolCallView[];
  phase: string | null;   // backend status phase fact (renderer maps to a label), or null
  progressText: string | null;  // LLM-authored interstitial prose (progress event)
  journal: TurnRecord[];  // last MAX_JOURNAL finished turns, newest first
}

const MAX_JOURNAL = 10;
const IDLE: TurnActivity = { active: false, steps: [], phase: null, progressText: null, journal: [] };
let state: TurnActivity = IDLE;
const listeners = new Set<() => void>();

function emit() { listeners.forEach((l) => l()); }

export function getTurnActivity(): TurnActivity { return state; }

export function setTurnActivity(patch: Partial<TurnActivity>): void {
  state = { ...state, ...patch };
  emit();
}

export function resetTurnActivity(): void {
  if (state === IDLE) return;
  const journal = state.steps.length > 0
    ? [{ endedAt: Date.now(), steps: state.steps }, ...state.journal].slice(0, MAX_JOURNAL)
    : state.journal;
  state = { ...IDLE, journal };
  emit();
}

/** Merge one turn record (foreground or background) into the journal, deduped by key. */
export function setTurnJournalEntry(rec: TurnRecord): void {
  const rest = rec.key ? state.journal.filter((r) => r.key !== rec.key) : state.journal;
  state = { ...state, journal: [rec, ...rest].slice(0, MAX_JOURNAL) };
  emit();
}

/** Test hook, full reset including the journal. */
export function __clearForTest(): void {
  state = IDLE;
  emit();
}

export function subscribeTurnActivity(cb: () => void): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

export function useTurnActivity(): TurnActivity {
  return useSyncExternalStore(subscribeTurnActivity, getTurnActivity, getTurnActivity);
}
