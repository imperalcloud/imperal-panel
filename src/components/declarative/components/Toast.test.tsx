/**
 * Toast — the transient notification primitive (bug sweep #19).
 *
 * The load-bearing bits pinned here:
 *   * it renders WITHOUT a ToastProvider. ui-kit's own useToast() throws when
 *     no provider is above it, and the declarative path has none — a component
 *     that reached for the hook would take down the whole extension panel.
 *   * duration=0 means "stay until dismissed", so an error the user must read
 *     does not evaporate mid-sentence.
 *   * an error is announced assertively; everything else politely.
 */
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { ImperalUIProvider } from '@imperal/ui-kit';
import DToast from './Toast';

function renderToast(props: Record<string, unknown>, onAction?: (a: unknown) => void) {
  cleanup();
  return render(
    <ImperalUIProvider>
      <DToast node={{ type: 'Toast', props }} onAction={onAction as never} />
    </ImperalUIProvider>,
  );
}

function box() {
  return (document.querySelector('[role="alert"]') ??
    document.querySelector('[role="status"]')) as HTMLElement | null;
}

describe('Toast', () => {
  beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
  afterEach(() => vi.useRealTimers());

  it('renders without a ToastProvider anywhere above it', () => {
    // The whole reason this component is self-contained: ui-kit's useToast()
    // throws without a provider, and the declarative renderer never adds one.
    expect(() => renderToast({ message: 'Draft saved', variant: 'success' })).not.toThrow();
    expect(screen.getByText('Draft saved')).toBeTruthy();
  });

  it('renders the title above the message when given one', () => {
    renderToast({ message: 'Deploy started', title: 'Queued', variant: 'info' });
    expect(screen.getByText('Queued')).toBeTruthy();
    expect(screen.getByText('Deploy started')).toBeTruthy();
  });

  it('uses the danger ramp for errors', () => {
    renderToast({ message: 'API unreachable', variant: 'error' });
    expect(box()?.className).toContain('bg-danger/10');
  });

  it('uses the success ramp for success', () => {
    renderToast({ message: 'Saved', variant: 'success' });
    expect(box()?.className).toContain('bg-success/10');
  });

  it('normalises tone aliases from hand-built nodes', () => {
    // The SDK normalises these, but a node assembled by hand may not.
    // warn uses the semantic --imp-color-warning token, not a palette literal.
    renderToast({ message: 'Careful', variant: 'warning' });
    expect(box()?.className).toContain('bg-warning/10');
  });

  it('falls back to info for an unknown tone instead of rendering nothing', () => {
    renderToast({ message: 'Hello', variant: 'chartreuse' });
    expect(box()?.className).toContain('bg-primary/10');
  });

  it('announces errors assertively and everything else politely', () => {
    renderToast({ message: 'Broke', variant: 'error' });
    expect(document.querySelector('[aria-live="assertive"]')).toBeTruthy();
    expect(document.querySelector('[role="alert"]')).toBeTruthy();

    renderToast({ message: 'Fine', variant: 'success' });
    expect(document.querySelector('[aria-live="polite"]')).toBeTruthy();
    expect(document.querySelector('[role="status"]')).toBeTruthy();
  });

  it('fades away after the default duration', () => {
    renderToast({ message: 'Saved' });
    expect(box()).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(5001);
    });
    expect(box()).toBeNull();
  });

  it('honours a custom duration', () => {
    renderToast({ message: 'Quick', duration: 1000 });
    act(() => {
      vi.advanceTimersByTime(1001);
    });
    expect(box()).toBeNull();
  });

  it('stays forever when duration is 0', () => {
    // An error the user must actually read must not disappear on its own.
    renderToast({ message: 'Read me', variant: 'error', duration: 0 });
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(box()).toBeTruthy();
  });

  it('can be dismissed by hand', () => {
    renderToast({ message: 'Saved', duration: 0 });
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(box()).toBeNull();
  });

  it('fires the action button and then dismisses', () => {
    const onAction = vi.fn();
    renderToast(
      {
        message: 'API unreachable',
        variant: 'error',
        duration: 0,
        action: { action: 'call', function: 'retry_sync' },
        action_label: 'Retry',
      },
      onAction,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onAction).toHaveBeenCalledWith({ action: 'call', function: 'retry_sync' });
    expect(box()).toBeNull();
  });

  it('shows no action button when only one half is provided', () => {
    renderToast({ message: 'x', action_label: 'Undo' });
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  it('renders nothing when the message is empty', () => {
    renderToast({ message: '' });
    expect(box()).toBeNull();
  });
});
