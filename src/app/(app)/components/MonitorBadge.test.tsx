import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, act } from '@testing-library/react';
import { setTurnActivity, resetTurnActivity } from '@/lib/turn-activity';
import MonitorBadge from './MonitorBadge';

vi.mock('@/lib/use-session', () => ({ useSession: () => ({ imperal_id: 'u1' }) }));

// Capture the 'task'-scope SSE handler so tests can inject events.
let taskHandler: ((e: unknown) => void) | null = null;
vi.mock('@/lib/use-events', () => ({
  useEvent: (scope: string, handler: (e: unknown) => void) => {
    if (scope === 'task') taskHandler = handler;
  },
  useSSEStatus: () => 'connected',
}));

function taskEvent(id: string, action: string) {
  return { scope: 'task', id, action, user_id: 'u1', data: { task_id: id, user_id: 'u1' } };
}

describe('MonitorBadge', () => {
  beforeEach(() => {
    resetTurnActivity();
    taskHandler = null;
    // Initial /api/tasks/active sync, empty by default.
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => [] }));
  });
  it('does not show spinner when only foreground turn active (no background tasks)', () => {
    setTurnActivity({ active: true });
    render(<MonitorBadge onClick={() => {}} />);
    // Foreground turns belong to chat; tray spinner is reserved for real background tasks
    expect(document.querySelector('.animate-spin')).toBeFalsy();
  });
  it('shows grid icon when idle', () => {
    render(<MonitorBadge onClick={() => {}} />);
    expect(document.querySelector('.animate-spin')).toBeFalsy();
  });
  it('renders the running background-task COUNT next to the spinner (task SSE events)', () => {
    const { container } = render(<MonitorBadge onClick={() => {}} />);
    expect(taskHandler).toBeTruthy();
    act(() => {
      taskHandler!(taskEvent('t1', 'promoted'));
      taskHandler!(taskEvent('t2', 'promoted'));
    });
    expect(document.querySelector('.animate-spin')).toBeTruthy();
    expect(container.querySelector('.tabular-nums')?.textContent).toBe('2');
    // Completion decrements the count; last completion clears it.
    act(() => { taskHandler!(taskEvent('t2', 'completed')); });
    expect(container.querySelector('.tabular-nums')?.textContent).toBe('1');
    act(() => { taskHandler!(taskEvent('t1', 'completed')); });
    expect(container.querySelector('.tabular-nums')).toBeFalsy();
    expect(document.querySelector('.animate-spin')).toBeFalsy();
  });
  it("ignores another user's task events", () => {
    const { container } = render(<MonitorBadge onClick={() => {}} />);
    act(() => {
      taskHandler!({ scope: 'task', id: 'tx', action: 'promoted', user_id: 'u2', data: { task_id: 'tx', user_id: 'u2' } });
    });
    expect(container.querySelector('.tabular-nums')).toBeFalsy();
  });
});
