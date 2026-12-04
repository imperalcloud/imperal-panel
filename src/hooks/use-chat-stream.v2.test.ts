// Slice-5 T9: step_started/step_finished (render v2) reducer cases. The
// backend dual-emits both vocabularies during the T8 compat window, so the
// reducer must accept BOTH and never double-render a step (dedup by
// step_id === call_id -- confirmed at the backend source: backend tool executor.
// execute_tool_step reuses the SAME call_id as step_started's step_id).
import { describe, it, expect } from 'vitest';
import { __reducer as reducer, __init as init } from './use-chat-stream';
import { stepLabel } from '@/lib/step-label';

describe('use-chat-stream v2 (step_started/step_finished)', () => {
  it('step_started appends a step the same way tool_call does', () => {
    const s = reducer(init('m1'), {
      t: 'step_started',
      payload: { step_id: 's1', kind: 'ext_tool', app_id: 'mail', tool: 'search_messages', intent: 'read' },
    } as any);
    expect(s.toolCalls).toHaveLength(1);
    expect(s.toolCalls[0]).toMatchObject({ call_id: 's1', app_id: 'mail', tool: 'search_messages', intent: 'read' });
  });

  it('step_finished merges ok/duration_ms into the matching step by step_id', () => {
    let s = reducer(init('m1'), {
      t: 'step_started',
      payload: { step_id: 's1', kind: 'ext_tool', app_id: 'mail', tool: 'list', intent: 'read' },
    } as any);
    s = reducer(s, {
      t: 'step_finished',
      payload: { step_id: 's1', ok: true, duration_ms: 250, summary_facts: { ok: true, count: 3 } },
    } as any);
    expect(s.toolCalls[0].ok).toBe(true);
    expect(s.toolCalls[0].duration_ms).toBe(250);
  });

  it('step_finished tokens maps onto ToolCallView.price (the existing "N tok" UI slot)', () => {
    let s = reducer(init('m1'), {
      t: 'step_started',
      payload: { step_id: 's1', kind: 'tool', app_id: 'mail', tool: 'list', intent: 'read' },
    } as any);
    s = reducer(s, {
      t: 'step_finished',
      payload: { step_id: 's1', ok: true, duration_ms: 100, summary_facts: {}, tokens: 42 },
    } as any);
    expect(s.toolCalls[0].price).toBe(42);
  });

  it('dedups: tool_call then step_started with the SAME id renders ONE step, not two', () => {
    let s = reducer(init('m1'), {
      t: 'tool_call',
      payload: { call_id: 'c1', app_id: 'mail', tool: 'list', intent: 'read' },
    } as any);
    s = reducer(s, {
      t: 'step_started',
      payload: { step_id: 'c1', kind: 'ext_tool', app_id: 'mail', tool: 'list', intent: 'read' },
    } as any);
    expect(s.toolCalls).toHaveLength(1);
  });

  it('dedups the reverse order: step_started then tool_call with the SAME id', () => {
    let s = reducer(init('m1'), {
      t: 'step_started',
      payload: { step_id: 'c1', kind: 'ext_tool', app_id: 'mail', tool: 'list', intent: 'read' },
    } as any);
    s = reducer(s, {
      t: 'tool_call',
      payload: { call_id: 'c1', app_id: 'mail', tool: 'list', intent: 'read' },
    } as any);
    expect(s.toolCalls).toHaveLength(1);
  });

  it('dual-finish: old tool_result (with price) then v2 step_finished (no tokens) preserves price', () => {
    let s = reducer(init('m1'), {
      t: 'tool_call',
      payload: { call_id: 'c1', app_id: 'mail', tool: 'list', intent: 'read' },
    } as any);
    s = reducer(s, {
      t: 'tool_result',
      payload: { call_id: 'c1', ok: true, duration_ms: 300, price: 7 },
    } as any);
    // v2 twin arrives WITHOUT tokens (backend hasn't wired it at this call site yet) --
    // must NOT clobber the price the old render already set.
    s = reducer(s, {
      t: 'step_finished',
      payload: { step_id: 'c1', ok: true, duration_ms: 300, summary_facts: { ok: true, count: 1 } },
    } as any);
    expect(s.toolCalls[0].price).toBe(7);
    expect(s.toolCalls[0].ok).toBe(true);
    expect(s.toolCalls[0].duration_ms).toBe(300);
  });

  it('step_started with empty/omitted intent degrades gracefully to a valid literal', () => {
    const s = reducer(init('m1'), {
      t: 'step_started',
      payload: { step_id: 's1', kind: 'local_tool', tool: 'read_file' },
    } as any);
    expect(['read', 'write', 'destructive']).toContain(s.toolCalls[0].intent);
  });

  it('stepLabel renders a v2-sourced step identically to an equivalent old tool_call step (label-ladder parity)', () => {
    const viaV2 = reducer(init('m1'), {
      t: 'step_started',
      payload: { step_id: 's1', kind: 'ext_tool', app_id: 'notes', tool: 'tool_notes_create', intent: 'write' },
    } as any);
    const viaOld = reducer(init('m1'), {
      t: 'tool_call',
      payload: { call_id: 's1', app_id: 'notes', tool: 'tool_notes_create', intent: 'write' },
    } as any);
    expect(stepLabel(viaV2.toolCalls[0])).toBe(stepLabel(viaOld.toolCalls[0]));
    expect(stepLabel(viaV2.toolCalls[0])).toBe('notes · create');
  });

  it('step_started for a local tool (no app_id) still produces a sane label, no crash', () => {
    const s = reducer(init('m1'), {
      t: 'step_started',
      payload: { step_id: 's1', kind: 'local_tool', tool: 'read_file' },
    } as any);
    expect(stepLabel(s.toolCalls[0])).toBe('read file');
  });

  it('step_finished stores summary_facts (v2 structured facts) on the view', () => {
    let s = reducer(init('m1'), { t: 'step_started', payload: { step_id: 's1', kind: 'ext_tool', app_id: 'tasks', tool: 'query_all', intent: 'read' } } as any);
    s = reducer(s, { t: 'step_finished', payload: { step_id: 's1', ok: true, duration_ms: 120, summary_facts: { ok: true, count: 3, entity_kind: 'task', ids: ['a','b','c'] } } } as any);
    expect(s.toolCalls[0].summaryFacts).toMatchObject({ count: 3, entity_kind: 'task' });
  });

  it('reset clears v2 steps like it clears old ones', () => {
    let s = reducer(init('m1'), {
      t: 'step_started',
      payload: { step_id: 's1', kind: 'tool', app_id: 'mail', tool: 'list', intent: 'read' },
    } as any);
    s = reducer(s, { t: 'reset', msgId: 'm2' } as any);
    expect(s.toolCalls).toHaveLength(0);
  });
});
