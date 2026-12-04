// persisted: `progress` events (LLM interstitial prose) flow into the reducer
// and reset cleanly between messages. Pure-reducer tests via the
// test-only exports (house pattern, mirrors use-chat-stream.status.test.ts).
import { describe, it, expect } from 'vitest';
import { __reducer, __init } from './use-chat-stream';

describe('progress events', () => {
  it('stores progress text and keeps tool calls intact', () => {
    let s = __init('m1');
    s = __reducer(s, {
      t: 'tool_call',
      payload: { call_id: 'c1', app_id: 'mail', tool: 'list_messages', intent: 'read' },
    } as any);
    s = __reducer(s, { t: 'progress', text: 'Checking your inbox…' } as any);
    expect(s.progressText).toBe('Checking your inbox…');
    expect(s.toolCalls).toHaveLength(1);
  });

  it('moves connecting → streaming on first progress', () => {
    const s = __reducer(__init('m1'), { t: 'progress', text: 'x' } as any);
    expect(s.status).toBe('streaming');
  });

  it('empty progress text keeps the previous line', () => {
    let s = __reducer(__init('m1'), { t: 'progress', text: 'first' } as any);
    s = __reducer(s, { t: 'progress', text: '' } as any);
    expect(s.progressText).toBe('first');
  });

  it('reset clears progress', () => {
    let s = __reducer(__init('m1'), { t: 'progress', text: 'x' } as any);
    s = __reducer(s, { t: 'reset', msgId: 'm2' } as any);
    expect(s.progressText).toBeNull();
  });
});
