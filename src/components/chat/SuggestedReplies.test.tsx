import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import SuggestedReplies, { stepsOf } from './SuggestedReplies';

const S = (label: string, n: number | null = null, send?: string) => ({ n, label, send: send ?? label });

describe('SuggestedReplies', () => {
  it('shows the answer step number as a badge and sends the full message', () => {
    const onPick = vi.fn();
    render(<SuggestedReplies steps={[S('Check logs', 2, 'Check the deploy logs for the last hour')]} onPick={onPick} disabled={false} />);
    expect(screen.getByText('2')).toBeTruthy();
    fireEvent.click(screen.getByText('Check logs'));
    expect(onPick).toHaveBeenCalledWith('Check the deploy logs for the last hour');
  });

  it('shows no badge for an unnumbered step', () => {
    const { container } = render(<SuggestedReplies steps={[S('Показать непрочитанные')]} onPick={() => {}} disabled={false} />);
    expect(container.querySelector('[data-step-badge]')).toBeNull();
  });

  it('renders nothing for an empty list', () => {
    const { container } = render(<SuggestedReplies steps={[]} onPick={() => {}} disabled={false} />);
    expect(container.firstChild).toBeNull();
  });

  it('does not fire when disabled', () => {
    const onPick = vi.fn();
    render(<SuggestedReplies steps={[S('A')]} onPick={onPick} disabled={true} />);
    fireEvent.click(screen.getByText('A'));
    expect(onPick).not.toHaveBeenCalled();
  });

  it('caps at 3 chips', () => {
    render(<SuggestedReplies steps={['a', 'b', 'c', 'd', 'e'].map((x) => S(x))} onPick={() => {}} disabled={false} />);
    expect(screen.queryByText('d')).toBeNull();
    expect(screen.getByText('c')).toBeTruthy();
  });

  it('stepsOf prefers next_steps and falls back to plain suggestions', () => {
    expect(stepsOf({ next_steps: [S('X', 1, 'Do X')], suggestions: ['old'] })).toEqual([S('X', 1, 'Do X')]);
    expect(stepsOf({ suggestions: ['old'] })).toEqual([S('old')]);
    expect(stepsOf({ next_steps: [{ n: 'x', label: '', send: 1 } as never], suggestions: [] })).toEqual([]);
  });
});
