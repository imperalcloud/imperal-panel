import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import ChatInput from './ChatInput';

// Keep the voice recorder out of the picture, it's irrelevant to the
// send/stop button behavior under test and would otherwise fire a real
// fetch('/api/voice/voices') from useVoiceAvailable.
vi.mock('@/hooks/use-voice-available', () => ({
  useVoiceAvailable: () => false,
}));

afterEach(() => cleanup());

describe('ChatInput, idle', () => {
  it('renders the paper-plane Send button', () => {
    render(<ChatInput onSend={vi.fn()} sending={false} />);
    expect(screen.getByRole('button', { name: 'Send' })).toBeTruthy();
  });
});

describe('ChatInput, sending, no onStop (legacy behavior preserved)', () => {
  it('is disabled and still labeled Send', () => {
    render(<ChatInput onSend={vi.fn()} sending={true} />);
    const btn = screen.getByRole('button', { name: 'Send' });
    expect((btn as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('ChatInput, sending, with onStop', () => {
  it('is enabled with aria-label "Stop"', () => {
    const onStop = vi.fn();
    render(<ChatInput onSend={vi.fn()} sending={true} onStop={onStop} />);
    const btn = screen.getByRole('button', { name: 'Stop' });
    expect((btn as HTMLButtonElement).disabled).toBe(false);
  });

  it('renders the spinning ring AND a pause indicator centered inside it', () => {
    const onStop = vi.fn();
    const { container } = render(<ChatInput onSend={vi.fn()} sending={true} onStop={onStop} />);
    const btn = screen.getByRole('button', { name: 'Stop' });
    const spinner = btn.querySelector('svg.animate-spin');
    expect(spinner).toBeTruthy();
    const pauseIcon = screen.getByTestId('pause-icon');
    expect(pauseIcon).toBeTruthy();
    // pause icon must be layered on top of (inside the same wrapper as) the spinner
    expect(screen.getByTestId('stop-indicator').contains(spinner)).toBe(true);
    expect(screen.getByTestId('stop-indicator').contains(pauseIcon)).toBe(true);
    expect(container).toBeTruthy();
  });

  it('calls onStop (not onSend) when clicked', () => {
    const onSend = vi.fn();
    const onStop = vi.fn();
    render(<ChatInput onSend={onSend} sending={true} onStop={onStop} />);
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(onStop).toHaveBeenCalledOnce();
    expect(onSend).not.toHaveBeenCalled();
  });
});
