import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import ActivityChip from './ActivityChip';

const steps = [
  { step_id: 's1', app_id: 'mail', tool: 'list_messages', intent: 'read' as const, ok: true, duration_ms: 800 },
  { step_id: 's2', app_id: 'tasks', tool: 'create_task', intent: 'write' as const, ok: true, duration_ms: 1400 },
];

describe('ActivityChip', () => {
  it('renders collapsed with count and total duration', () => {
    render(<ActivityChip steps={steps} />);
    expect(screen.getByText(/⚡ 2 actions · 2.2s/)).toBeInTheDocument();
    expect(screen.queryByText(/list messages/)).not.toBeInTheDocument();
  });

  it('expands to the timeline on click', () => {
    render(<ActivityChip steps={steps} />);
    fireEvent.click(screen.getByRole('button'));
    expect(screen.getByText(/mail · list messages/)).toBeInTheDocument();
    expect(screen.getByText(/tasks · create task/)).toBeInTheDocument();
  });

  it('fires onStepClick with the step', () => {
    const onStepClick = vi.fn();
    render(<ActivityChip steps={steps} onStepClick={onStepClick} />);
    fireEvent.click(screen.getByRole('button'));
    fireEvent.click(screen.getByText(/mail · list messages/));
    expect(onStepClick).toHaveBeenCalledWith(steps[0]);
  });
});
