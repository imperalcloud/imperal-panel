import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import StepDetailDrawer from './StepDetailDrawer';

const detail = {
  ref: 'web-panel:m1:s1', app_id: 'mail', tool: 'list_messages', ok: true,
  duration_ms: 812, tokens: 0, trace_id: 'm1',
  args: { preview: '{"q": "unread"}', truncated: false, total_bytes: 15 },
  result: { preview: 'from <EMAIL> …', truncated: true, total_bytes: 9000 },
};

beforeEach(() => {
  (global as any).fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => detail });
});

describe('StepDetailDrawer', () => {
  it('fetches and renders the masked detail', async () => {
    render(<StepDetailDrawer refId="web-panel:m1:s1" onClose={() => {}} />);
    await waitFor(() => expect(screen.getByText(/mail · list_messages/)).toBeInTheDocument());
    expect((global as any).fetch).toHaveBeenCalledWith(
      '/api/activity/steps/web-panel%3Am1%3As1', { cache: 'no-store' });
    expect(screen.getByText(/\{"q": "unread"\}/)).toBeInTheDocument();
    expect(screen.getByText(/truncated \(9000 bytes total\)/)).toBeInTheDocument();
    expect(screen.getByText(/trace m1/)).toBeInTheDocument();
  });

  it('renders nothing when closed', () => {
    const { container } = render(<StepDetailDrawer refId={null} onClose={() => {}} />);
    expect(container.firstChild).toBeNull();
    expect((global as any).fetch).not.toHaveBeenCalled();
  });
});
