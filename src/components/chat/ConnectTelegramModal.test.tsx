import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import ConnectTelegramModal from './ConnectTelegramModal';

// QR generation is client-only (canvas); stub it so jsdom never touches canvas.
vi.mock('qrcode', () => ({ default: { toDataURL: vi.fn(async () => 'data:image/png;base64,QR') } }));

function mockFetch(map: Record<string, () => Response>) {
  global.fetch = vi.fn(async (url: any, opts: any) => {
    const key = `${(opts?.method || 'GET').toUpperCase()} ${String(url)}`;
    const h = map[key];
    return h ? h() : new Response('{}', { status: 200 });
  }) as any;
}

beforeEach(() => { vi.clearAllMocks(); });

describe('ConnectTelegramModal', () => {
  it('shows Connected + Unlink when already linked', async () => {
    mockFetch({
      'GET /api/connectors/telegram/status': () =>
        new Response(JSON.stringify({ linked: true }), { status: 200 }),
    });
    render(<ConnectTelegramModal open onClose={() => {}} />);
    expect(await screen.findByText(/^connected$/i)).toBeTruthy();
    expect(await screen.findByRole('button', { name: /unlink/i })).toBeTruthy();
  });

  it('mints a link and offers Open in Telegram when not linked', async () => {
    mockFetch({
      'GET /api/connectors/telegram/status': () =>
        new Response(JSON.stringify({ linked: false }), { status: 200 }),
      'POST /api/connectors/telegram/link': () =>
        new Response(JSON.stringify({ deep_link: 'https://t.me/webbee_tg_bot?start=link_abc', ttl: 600 }), { status: 200 }),
    });
    render(<ConnectTelegramModal open onClose={() => {}} />);
    const link = await screen.findByRole('link', { name: /open in telegram/i });
    expect(link.getAttribute('href')).toContain('t.me/webbee_tg_bot?start=link_abc');
  });

  it('shows a not-available note on 403', async () => {
    mockFetch({
      'GET /api/connectors/telegram/status': () => new Response('', { status: 403 }),
    });
    render(<ConnectTelegramModal open onClose={() => {}} />);
    expect(await screen.findByText(/not available/i)).toBeTruthy();
  });

  it('renders nothing when closed', () => {
    mockFetch({});
    const { container } = render(<ConnectTelegramModal open={false} onClose={() => {}} />);
    expect(container.innerHTML).toBe('');
  });
});
