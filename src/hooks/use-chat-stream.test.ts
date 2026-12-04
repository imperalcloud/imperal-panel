import { renderHook, act, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useChatStream } from './use-chat-stream';

class MockEventSource {
  static instances: MockEventSource[] = [];
  url: string;
  readyState = 0;
  handlers: Record<string, ((e: any) => void)[]> = {};
  onerror: ((e: any) => void) | null = null;
  constructor(url: string) {
    this.url = url;
    MockEventSource.instances.push(this);
    setTimeout(() => { this.readyState = 1; }, 0);
  }
  addEventListener(type: string, fn: any) {
    (this.handlers[type] = this.handlers[type] || []).push(fn);
  }
  removeEventListener(type: string, fn: any) {
    this.handlers[type] = (this.handlers[type] || []).filter((f: any) => f !== fn);
  }
  close() { this.readyState = 2; }
  fire(type: string, data: any, lastEventId?: string) {
    // lastEventId is the Redis entryId (used by browser for Last-Event-ID reconnect header).
    // Seq dedup now reads _seq from inside data JSON, not from e.lastEventId.
    const ev = { data: JSON.stringify(data), lastEventId: lastEventId ?? null } as any;
    (this.handlers[type] || []).forEach((h: any) => h(ev));
  }
}

beforeEach(() => {
  MockEventSource.instances.length = 0;
  (global as any).EventSource = MockEventSource;
});
afterEach(() => cleanup());

describe('useChatStream', () => {
  it('appends token deltas', async () => {
    const { result } = renderHook(() => useChatStream('123'));
    await act(async () => {
      const es = MockEventSource.instances[0];
      es.fire('token', { delta: 'Hello ', _seq: 1 }, '1714517233000-0');
      es.fire('token', { delta: 'world', _seq: 2 }, '1714517233001-0');
    });
    expect(result.current.text).toBe('Hello world');
    expect(result.current.status).toBe('streaming');
  });

  it('dedups by seq', async () => {
    const { result } = renderHook(() => useChatStream('123'));
    await act(async () => {
      const es = MockEventSource.instances[0];
      es.fire('token', { delta: 'A', _seq: 1 }, '1714517233000-0');
      es.fire('token', { delta: 'A', _seq: 1 }, '1714517233000-1'); // same _seq = dup
      es.fire('token', { delta: 'B', _seq: 2 }, '1714517233001-0');
    });
    expect(result.current.text).toBe('AB');
  });

  it('finalizes on done', async () => {
    const { result } = renderHook(() => useChatStream('123'));
    await act(async () => {
      const es = MockEventSource.instances[0];
      es.fire('token', { delta: 'x', _seq: 1 }, '1714517233000-0');
      es.fire('done', { content: 'x final' }, '1714517233001-0');
    });
    expect(result.current.status).toBe('done');
    expect(result.current.text).toBe('x final');
  });

  it('closes on error', async () => {
    const { result } = renderHook(() => useChatStream('123'));
    await act(async () => {
      const es = MockEventSource.instances[0];
      es.fire('error', { category: 'errors', key: 'errors.x', message: 'boom', retryable: false }, '1714517233000-0');
    });
    expect(result.current.status).toBe('error');
    expect(result.current.error?.message).toBe('boom');
  });

  it('tracks tool_call and tool_result', async () => {
    const { result } = renderHook(() => useChatStream('123'));
    await act(async () => {
      const es = MockEventSource.instances[0];
      es.fire('tool_call', { call_id: 'c1', app_id: 'mail', tool: 'list', intent: 'read' }, '1714517233000-0');
      es.fire('tool_result', { call_id: 'c1', ok: true, duration_ms: 120 }, '1714517233001-0');
    });
    expect(result.current.toolCalls).toHaveLength(1);
    expect(result.current.toolCalls[0].call_id).toBe('c1');
    expect(result.current.toolCalls[0].ok).toBe(true);
  });

  it('handles done-without-tokens (backend no-LLM template path)', async () => {
    const { result } = renderHook(() => useChatStream('123'));
    await act(async () => {
      const es = MockEventSource.instances[0];
      es.fire('done', { content: 'Уточните запрос.' }, '1714517233000-0');
    });
    expect(result.current.status).toBe('done');
    expect(result.current.text).toBe('Уточните запрос.');
  });

  it('passes null id as no-op (no EventSource created)', () => {
    renderHook(() => useChatStream(null));
    expect(MockEventSource.instances).toHaveLength(0);
  });

  it('ignores late net-error after done (Fix 4: post-done race guard)', async () => {
    const { result } = renderHook(() => useChatStream('123'));
    await act(async () => {
      const es = MockEventSource.instances[0];
      es.fire('done', { content: 'finished' }, '1714517233000-0');
      // Simulate onerror firing after done closes the EventSource
      es.readyState = 2;
      if (es.onerror) es.onerror({});
    });
    // status must remain 'done', not revert to 'error'
    expect(result.current.status).toBe('done');
  });
});
