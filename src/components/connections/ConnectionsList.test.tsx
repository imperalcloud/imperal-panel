import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ConnectionsList, { type Connection } from './ConnectionsList';

function mockFetch(map: Record<string, () => Response>) {
  global.fetch = vi.fn(async (url: any, opts: any) => {
    const key = `${(opts?.method || 'GET').toUpperCase()} ${String(url)}`;
    const h = map[key];
    return h ? h() : new Response('{}', { status: 200 });
  }) as any;
}

const CONNECTIONS: Connection[] = [
  {
    id: 'c1',
    kind: 'ssh',
    endpoint: '1.2.3.4:22',
    label: 'prod box',
    status: 'connected',
    username: 'root',
    created_at: '2026-01-01T00:00:00Z',
    last_ok_at: null,
  },
];

beforeEach(() => { vi.clearAllMocks(); });

describe('ConnectionsList', () => {
  it('renders a row per connection with label, endpoint and status', () => {
    mockFetch({});
    render(<ConnectionsList connections={CONNECTIONS} onChanged={() => {}} />);
    expect(screen.getByText('prod box')).toBeTruthy();
    expect(screen.getByText(/root@1\.2\.3\.4:22/)).toBeTruthy();
    expect(screen.getByText(/^connected$/i)).toBeTruthy();
  });

  it('shows an empty state with no connections', () => {
    mockFetch({});
    render(<ConnectionsList connections={[]} onChanged={() => {}} />);
    expect(screen.getByText(/no connections yet/i)).toBeTruthy();
  });

  it('calls the test endpoint and shows the result', async () => {
    mockFetch({
      'POST /api/connections/c1/test': () =>
        new Response(JSON.stringify({ ok: true, detail: 'reachable' }), { status: 200 }),
    });
    render(<ConnectionsList connections={CONNECTIONS} onChanged={() => {}} />);

    fireEvent.click(screen.getByRole('button', { name: /test/i }));

    await waitFor(() => expect(screen.getByText(/reachable/i)).toBeTruthy());
    expect((global.fetch as any).mock.calls[0][0]).toBe('/api/connections/c1/test');
    expect((global.fetch as any).mock.calls[0][1]).toMatchObject({ method: 'POST' });
  });

  it('asks for confirmation and deletes on Disconnect', async () => {
    const onChanged = vi.fn();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    mockFetch({
      'DELETE /api/connections/c1': () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
    });
    render(<ConnectionsList connections={CONNECTIONS} onChanged={onChanged} />);

    fireEvent.click(screen.getByRole('button', { name: /disconnect/i }));

    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect((global.fetch as any).mock.calls[0][0]).toBe('/api/connections/c1');
    expect((global.fetch as any).mock.calls[0][1]).toMatchObject({ method: 'DELETE' });
  });

  it('does not delete when confirmation is declined', () => {
    const onChanged = vi.fn();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    mockFetch({});
    render(<ConnectionsList connections={CONNECTIONS} onChanged={onChanged} />);

    fireEvent.click(screen.getByRole('button', { name: /disconnect/i }));

    expect((global.fetch as any).mock.calls.length).toBe(0);
    expect(onChanged).not.toHaveBeenCalled();
  });
});
