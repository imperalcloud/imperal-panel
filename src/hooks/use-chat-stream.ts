'use client';
import { useEffect, useReducer } from 'react';

export interface ToolCallView {
  call_id: string;
  app_id: string;
  tool: string;
  intent: 'read' | 'write' | 'destructive';
  ok?: boolean;
  duration_ms?: number;
  summary?: string;
  price?: number;
  /** v2 structured facts (structured step events): what the step touched -- no prose. */
  summaryFacts?: { ok?: boolean; entity_kind?: string; count?: number; ids?: string[] };
}

// Render v2 (Slice-5 T8/T9, dual-emit compat window): step_started/
// step_finished are the FACTS-ONLY twin of tool_call/tool_result, keyed by
// `step_id` -- the backend REUSES the SAME id it already uses as `call_id`
// for the old vocabulary (confirmed at the source: backend tool executor.
// execute_tool_step passes `step_id=_cid`), so `call_id === step_id` is the
// dedup key across both vocabularies. `intent` is optional on step_started
// (the backend omits it when falsy) -- default to 'read' when absent/invalid,
// matching the backend's own default for the equivalent old-vocab field.
const _INTENTS = ['read', 'write', 'destructive'] as const;
function coerceIntent(v: unknown): ToolCallView['intent'] {
  return (_INTENTS as readonly string[]).includes(v as string) ? (v as ToolCallView['intent']) : 'read';
}

interface StepStartedPayload {
  step_id: string;
  kind: string;
  app_id?: string;
  tool?: string;
  intent?: string;
}

interface StepFinishedPayload {
  step_id: string;
  ok: boolean;
  duration_ms: number;
  // Structured facts (count/entity_kind/ids/ok) -- structured step events.
  // Not rendered as text today (no summary-string slot in the live
  // timeline); carried through for a future drill-down, never used to
  // synthesize prose here.
  summary_facts?: Record<string, unknown>;
  // v2's replacement for the old vocabulary's per-step `price` (the UI's
  // existing "N tok" slot -- ToolCallView.price). Optional: today's backend
  // call sites don't populate it yet, so a v2-only step renders without a
  // charge line until a follow-up backend task wires it, same as a
  // zero/undefined price does today.
  tokens?: number;
}

export type ChatStreamStatus = 'idle' | 'connecting' | 'streaming' | 'done' | 'error';

interface State {
  text: string;
  /** Native model reasoning (reasoning stream): streamed as
   *  `thinking` events with the same {delta,_seq} shape as tokens. Display
   *  only — never part of `text`, never persisted, cleared on reset. */
  thinkingText: string;
  status: ChatStreamStatus;
  toolCalls: ToolCallView[];
  phase: string | null;
  progressText: string | null;
  error: { category: string; key: string; message: string; retryable: boolean } | null;
  actionMeta: Record<string, unknown> | null;
  /** Message type from SSE done-render (function_call / response / automation). */
  type: string | null;
  seenSeqs: Set<number>;
  /** The assistant_message_id this state belongs to. Prevents stale state
   *  from a previous message leaking into the render cycle where the new
   *  id has been set but the reducer reset hasn't committed yet. */
  msgId: string | null;
}

type Action =
  | { t: 'reset'; msgId: string | null }
  | { t: 'token'; delta: string; seq: number }
  | { t: 'thinking'; delta: string; seq: number }
  | { t: 'tool_call'; payload: ToolCallView }
  | { t: 'tool_result'; payload: { call_id: string; ok: boolean; duration_ms: number; summary?: string; price?: number } }
  | { t: 'step_started'; payload: StepStartedPayload }
  | { t: 'step_finished'; payload: StepFinishedPayload }
  | { t: 'done'; content: string; actionMeta?: Record<string, unknown>; type?: string }
  | { t: 'error'; error: NonNullable<State['error']> }
  | { t: 'status'; phase: string; label?: string }
  | { t: 'progress'; text: string };

const INIT: State = {
  text: '', thinkingText: '', status: 'connecting', toolCalls: [], phase: null, progressText: null, error: null,
  actionMeta: null, type: null, seenSeqs: new Set(), msgId: null,
};

function makeInit(msgId: string | null): State {
  return { text: '', thinkingText: '', status: 'connecting', toolCalls: [], phase: null, progressText: null, error: null, actionMeta: null, type: null, seenSeqs: new Set(), msgId };
}

function reducer(state: State, action: Action): State {
  switch (action.t) {
    case 'reset':
      return makeInit(action.msgId);
    case 'token':
      if (state.seenSeqs.has(action.seq)) return state;
      return {
        ...state,
        text: state.text + action.delta,
        status: state.status === 'connecting' ? 'streaming' : state.status,
        seenSeqs: new Set(state.seenSeqs).add(action.seq),
      };
    case 'thinking':
      // Native reasoning deltas (reasoning stream): same
      // {delta,_seq} shape as tokens, deduped by the SAME seq space. They
      // accumulate into thinkingText only — never into the answer text.
      if (state.seenSeqs.has(action.seq)) return state;
      return {
        ...state,
        thinkingText: state.thinkingText + action.delta,
        status: state.status === 'connecting' ? 'streaming' : state.status,
        seenSeqs: new Set(state.seenSeqs).add(action.seq),
      };
    case 'tool_call':
      // Dedup guard (dual-emit compat window): a v2 step_started for the
      // SAME id may already have rendered this step.
      if (state.toolCalls.some(tc => tc.call_id === action.payload.call_id)) return state;
      return { ...state, toolCalls: [...state.toolCalls, action.payload] };
    case 'tool_result':
      return {
        ...state,
        toolCalls: state.toolCalls.map(tc =>
          tc.call_id === action.payload.call_id
            ? { ...tc, ok: action.payload.ok, duration_ms: action.payload.duration_ms, summary: action.payload.summary, price: action.payload.price }
            : tc
        ),
      };
    case 'step_started': {
      // Dedup guard: the old tool_call for the SAME step_id may already
      // have rendered this step (dual-emit fires both, in either order
      // depending on caller).
      if (state.toolCalls.some(tc => tc.call_id === action.payload.step_id)) return state;
      const view: ToolCallView = {
        call_id: action.payload.step_id,
        app_id: action.payload.app_id ?? '',
        tool: action.payload.tool ?? '',
        intent: coerceIntent(action.payload.intent),
      };
      return { ...state, toolCalls: [...state.toolCalls, view] };
    }
    case 'step_finished':
      return {
        ...state,
        toolCalls: state.toolCalls.map((tc) => {
          if (tc.call_id !== action.payload.step_id) return tc;
          const next: ToolCallView = { ...tc, ok: action.payload.ok, duration_ms: action.payload.duration_ms };
          // Only overwrite price when v2 actually carries tokens -- an
          // already-applied old-vocab tool_result's price must survive an
          // un-populated v2 twin (today's real-world shape).
          if (action.payload.tokens !== undefined) next.price = action.payload.tokens;
          if (action.payload.summary_facts && Object.keys(action.payload.summary_facts).length > 0) {
            next.summaryFacts = action.payload.summary_facts as ToolCallView['summaryFacts'];
          }
          return next;
        }),
      };
    case 'done':
      return {
        ...state,
        text: action.content, // authoritative final text (covers no-LLM template path too)
        status: 'done',
        actionMeta: action.actionMeta ?? null,
        type: action.type ?? null,
      };
    case 'error':
      // Guard against late net-error after done already fired (onerror fires on close).
      if (state.status === 'done') return state;
      return { ...state, status: 'error', error: action.error };
    case 'status':
      return { ...state, phase: (action as any).label ?? action.phase ?? state.phase };
    case 'progress':
      return {
        ...state,
        progressText: action.text || state.progressText,
        status: state.status === 'connecting' ? 'streaming' : state.status,
      };
    default:
      return state;
  }
}

export function useChatStream(assistantMessageId: string | null) {
  const [state, dispatch] = useReducer(reducer, INIT);

  useEffect(() => {
    if (!assistantMessageId) return;
    // Reset reducer state for the new subscription so terminal/intermediate
    // state from the previous message can't leak into this one's render.
    dispatch({ t: 'reset', msgId: assistantMessageId });

    const url = `/api/assistant/messages/${assistantMessageId}/stream`;
    const es = new EventSource(url);

    const onToken = (e: MessageEvent) => {
      try {
        const d = JSON.parse(e.data);
        const seq = Number(d._seq ?? 0);
        dispatch({ t: 'token', delta: d.delta, seq });
      } catch {}
    };
    const onThinking = (e: MessageEvent) => {
      try {
        const d = JSON.parse(e.data);
        const seq = Number(d._seq ?? 0);
        dispatch({ t: 'thinking', delta: d.delta, seq });
      } catch {}
    };
    const onToolCall = (e: MessageEvent) => {
      try { dispatch({ t: 'tool_call', payload: JSON.parse(e.data) }); } catch {}
    };
    const onToolResult = (e: MessageEvent) => {
      try { dispatch({ t: 'tool_result', payload: JSON.parse(e.data) }); } catch {}
    };
    const onStepStarted = (e: MessageEvent) => {
      try { dispatch({ t: 'step_started', payload: JSON.parse(e.data) }); } catch {}
    };
    const onStepFinished = (e: MessageEvent) => {
      try { dispatch({ t: 'step_finished', payload: JSON.parse(e.data) }); } catch {}
    };
    const onProgress = (e: MessageEvent) => {
      try {
        const d = JSON.parse(e.data);
        dispatch({ t: 'progress', text: String(d.llm_text ?? '') });
      } catch {}
    };
    const onStatus = (e: MessageEvent) => {
      try {
        const d = JSON.parse(e.data);
        dispatch({ t: 'status', phase: d.phase, label: d.label } as any);
      } catch {}
    };
    const onDone = (e: MessageEvent) => {
      try {
        const d = JSON.parse(e.data);
        dispatch({ t: 'done', content: d.content ?? '', actionMeta: d._action_meta, type: d.type });
      } catch {}
      es.close();
    };
    const onErrEvt = (e: MessageEvent) => {
      try {
        const d = JSON.parse(e.data);
        dispatch({ t: 'error', error: d });
      } catch {
        dispatch({ t: 'error', error: { category: 'errors', key: 'errors.stream_malformed', message: 'malformed error event', retryable: false } });
      }
      es.close();
    };
    const onNetErr = () => {
      if (es.readyState === 2) {
        dispatch({ t: 'error', error: { category: 'errors', key: 'errors.stream_broken', message: 'connection lost', retryable: true } });
      }
    };

    es.addEventListener('token', onToken);
    es.addEventListener('thinking', onThinking);
    es.addEventListener('tool_call', onToolCall);
    es.addEventListener('tool_result', onToolResult);
    es.addEventListener('step_started', onStepStarted);
    es.addEventListener('step_finished', onStepFinished);
    es.addEventListener('status', onStatus);
    es.addEventListener('progress', onProgress);
    es.addEventListener('done', onDone);
    es.addEventListener('error', onErrEvt);
    es.onerror = onNetErr;

    return () => {
      es.removeEventListener('token', onToken);
      es.removeEventListener('thinking', onThinking);
      es.removeEventListener('tool_call', onToolCall);
      es.removeEventListener('tool_result', onToolResult);
      es.removeEventListener('step_started', onStepStarted);
      es.removeEventListener('step_finished', onStepFinished);
      es.removeEventListener('status', onStatus);
      es.removeEventListener('progress', onProgress);
      es.removeEventListener('done', onDone);
      es.removeEventListener('error', onErrEvt);
      es.close();
    };
  }, [assistantMessageId]);

  // Return a fresh INIT view when the reducer's msgId doesn't match the
  // current subscription id, this covers the one render between
  // setAssistantMessageId(B) and dispatch({t:'reset'}) committing, where the
  // reducer still holds state for message A. Without this the ChatClient
  // merge-effect would briefly paint A's text into B's placeholder.
  if (state.msgId !== assistantMessageId) {
    return makeInit(assistantMessageId);
  }
  return state;
}

// Test-only exports (pure reducer + initializer). Not used by app code.
export const __reducer = reducer;
export const __init = makeInit;
