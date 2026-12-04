// reasoning stream (2026-08-27): native reasoning deltas
// (backend stream_emitter type "thinking", {delta,_seq} shape) flow into
// state.thinkingText -- NEVER into the answer text, deduped by the same
// seq space as tokens, cleared on reset. Pure-reducer tests via the
// test-only exports (house pattern, mirrors use-chat-stream.progress.test.ts).
import { describe, it, expect } from 'vitest';
import { __reducer, __init } from './use-chat-stream';

describe('thinking events (native reasoning stream)', () => {
  it('accumulates thinking deltas into thinkingText, never into text', () => {
    let s = __init('m1');
    s = __reducer(s, { t: 'thinking', delta: 'Let me ', seq: 1 } as any);
    s = __reducer(s, { t: 'thinking', delta: 'check…', seq: 2 } as any);
    expect(s.thinkingText).toBe('Let me check…');
    expect(s.text).toBe('');
  });

  it('interleaves with tokens without cross-contamination', () => {
    let s = __init('m1');
    s = __reducer(s, { t: 'thinking', delta: 'reasoning', seq: 1 } as any);
    s = __reducer(s, { t: 'token', delta: 'answer', seq: 2 } as any);
    expect(s.thinkingText).toBe('reasoning');
    expect(s.text).toBe('answer');
  });

  it('dedupes by seq (Last-Event-ID replay safety)', () => {
    let s = __init('m1');
    s = __reducer(s, { t: 'thinking', delta: 'x', seq: 7 } as any);
    s = __reducer(s, { t: 'thinking', delta: 'x', seq: 7 } as any);
    expect(s.thinkingText).toBe('x');
  });

  it('moves connecting → streaming on first thinking delta', () => {
    const s = __reducer(__init('m1'), { t: 'thinking', delta: 'x', seq: 1 } as any);
    expect(s.status).toBe('streaming');
  });

  it('reset clears thinkingText for the next message', () => {
    let s = __reducer(__init('m1'), { t: 'thinking', delta: 'x', seq: 1 } as any);
    s = __reducer(s, { t: 'reset', msgId: 'm2' } as any);
    expect(s.thinkingText).toBe('');
  });
});
