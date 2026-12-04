import { NextRequest, NextResponse } from 'next/server';
import { fetchApps } from '@/lib/marketplace';
import { getSession } from '@/lib/session';
import { getImperalId } from '@/lib/resolve-user';

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  // Forward the logged-in user so the gateway returns per-user `is_installed`
  // on each card (Install/Uninstall state on the listing, not just detail).
  const session = await getSession();
  const userId = session ? (await getImperalId(session)) ?? undefined : undefined;
  const data = await fetchApps({
    search: sp.get('search') || '',
    category: sp.get('category') || '',
    sort: sp.get('sort') || 'actions',
    page: parseInt(sp.get('page') || '1'),
    per_page: parseInt(sp.get('per_page') || '20'),
    userId,
  });
  return NextResponse.json(data);
}
