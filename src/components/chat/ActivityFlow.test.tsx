import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import ActivityFlow from './ActivityFlow';

describe('ActivityFlow', () => {
  it('renders one row per step; running step shows a spinner', () => {
    render(<ActivityFlow steps={[
      { call_id: 'c1', app_id: 'mail', tool: 'search_messages', intent: 'read', ok: true, duration_ms: 800 },
      { call_id: 'c2', app_id: 'mail', tool: 'send_message', intent: 'write' },
    ]} phase={null} />);
    expect(screen.getByText(/search messages/)).toBeTruthy();
    expect(screen.getByText(/send message/)).toBeTruthy();
    expect(document.querySelector('.animate-spin')).toBeTruthy(); // c2 still running
    expect(screen.getByText(/0\.8s/)).toBeTruthy(); // c1 done with duration
  });

  it('falls back to the phase label when there are no steps', () => {
    render(<ActivityFlow steps={[]} phase="Пишу ответ" />);
    expect(screen.getByText('Пишу ответ')).toBeTruthy();
  });

  it('renders nothing when no steps and no phase', () => {
    const { container } = render(<ActivityFlow steps={[]} phase={null} />);
    expect(container.firstChild).toBeNull();
  });
});
