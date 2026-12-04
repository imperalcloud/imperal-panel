import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ComposerMenu from './ComposerMenu';

beforeEach(() => {
  vi.clearAllMocks();
  global.fetch = vi.fn(async () =>
    new Response(JSON.stringify({ linked: false }), { status: 200 }),
  ) as any;
});

describe('ComposerMenu', () => {
  it('renders the ⋮ trigger and stays collapsed by default', () => {
    render(<ComposerMenu />);
    expect(screen.getByRole('button', { name: /more options/i })).toBeTruthy();
    expect(screen.queryByText(/connect telegram/i)).toBeNull();
  });

  it('opens the menu on click and shows the Connect Telegram item', async () => {
    render(<ComposerMenu />);
    fireEvent.click(screen.getByRole('button', { name: /more options/i }));
    expect(await screen.findByText(/connect telegram/i)).toBeTruthy();
  });
});
