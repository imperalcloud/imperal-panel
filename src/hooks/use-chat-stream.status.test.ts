import { describe, it, expect } from 'vitest';
import { __reducer as reducer, __init as init } from './use-chat-stream';

describe('use-chat-stream status', () => {
  it('records the latest status label as phase', () => {
    let s = init('m1');
    s = reducer(s, { t: 'status', phase: 'working', label: 'Работаю с почтой' } as any);
    expect((s as any).phase).toBe('Работаю с почтой');
  });

  it('tool_call then tool_result updates the same step', () => {
    let s = init('m1');
    s = reducer(s, { t: 'tool_call', payload: { call_id: 'c1', app_id: 'mail', tool: 'search_messages', intent: 'read' } } as any);
    expect(s.toolCalls).toHaveLength(1);
    s = reducer(s, { t: 'tool_result', payload: { call_id: 'c1', ok: true, duration_ms: 800 } } as any);
    expect(s.toolCalls[0].ok).toBe(true);
    expect(s.toolCalls[0].duration_ms).toBe(800);
  });
});
