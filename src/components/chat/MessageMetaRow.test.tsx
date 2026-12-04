import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import MessageMetaRow from './MessageMetaRow';

beforeEach(() => {
  Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
});

describe('MessageMetaRow', () => {
  it('shows LLM token count, HIDES the USD cost, and copies the FULL message id on click', () => {
    render(<MessageMetaRow llmTokens={1240} costUsd={0.0023} messageId="msg_9f3a1c7d2b4e5061" />);
    expect(screen.getByText('1,240')).toBeTruthy();

    // The USD cost is deliberately NOT rendered. Commit 0e5c437 ("hide LLM USD
    // cost under the answer card") removed it from the meta strip on purpose:
    // the message record still carries costUsd, but the real price stays
    // hidden from the user. This assertion used to expect '0.0023' and was not
    // updated with that change, so the suite has been red ever since -- which
    // is worse than useless, because a genuinely broken test is indistinguish-
    // able from this one at a glance.
    //
    // Flipped rather than deleted: as a negative assertion it now guards the
    // product decision, so re-introducing the price by accident fails here.
    expect(screen.queryByText('0.0023')).toBeNull();

    fireEvent.click(screen.getByText(/msg_9f3a…/));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('msg_9f3a1c7d2b4e5061');
  });

  it('shows a BYOLLM chip with the model name', () => {
    render(<MessageMetaRow byollm model="qwen3.5:27b" />);
    expect(screen.getByText('qwen3.5:27b')).toBeTruthy();
  });

  it('shows the platform charge with the canonical credits glyph (not a lightning bolt)', () => {
    const { container } = render(<MessageMetaRow tokensCharged={5} />);
    expect(screen.getByText('5')).toBeTruthy();
    // same glyph as the System Tray balance counter
    expect(container.querySelector('path[d^="M12 7v10"]')).toBeTruthy();
    // never the old lightning-bolt
    expect(container.innerHTML).not.toContain('M13 2 3 14h7');
  });

  it('renders nothing when everything is absent/zero', () => {
    const { container } = render(<MessageMetaRow llmTokens={0} costUsd={0} />);
    expect(container.firstChild).toBeNull();
  });
});
