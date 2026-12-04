import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import LiveActivityTimeline from './LiveActivityTimeline';

// AppIcon fetches /api icons, stub it (unit scope is the timeline itself).
vi.mock('@/components/AppIcon', () => ({
  default: ({ appId }: { appId: string }) => <span data-testid={`icon-${appId}`} />,
}));

const step = (over: Record<string, unknown> = {}) => ({
  call_id: 'c1', app_id: 'mail', tool: 'list_messages', intent: 'read' as const, ...over,
});

describe('LiveActivityTimeline', () => {
  it('renders a row per step with the app icon and label', () => {
    render(<LiveActivityTimeline steps={[step(), step({ call_id: 'c2', ok: true, duration_ms: 1200 })]} phase={null} progressText={null} />);
    expect(screen.getAllByTestId('icon-mail')).toHaveLength(2);
    expect(screen.getAllByText(/mail · list messages/)).toHaveLength(2);
    expect(screen.getByText(/✓ 1.2s/)).toBeInTheDocument();
  });

  it('shows LLM progress prose at the bottom when present', () => {
    render(<LiveActivityTimeline steps={[step()]} phase="brain" progressText="Смотрю входящие…" />);
    expect(screen.getByText('Смотрю входящие…')).toBeInTheDocument();
  });

  it('maps bare phase facts to labels when no progress', () => {
    render(<LiveActivityTimeline steps={[]} phase="classify" progressText={null} />);
    expect(screen.getByText('Deciding next step...')).toBeInTheDocument();
  });
});
