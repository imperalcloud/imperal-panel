import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gatewayUrl } from "@/lib/endpoints";

const TOKEN = process.env.AUTH_GATEWAY_SERVICE_TOKEN || '';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const userId = session.imperal_id || session.uid;
  const role = session.role || 'user';
  const searchParams = req.nextUrl.searchParams;

  // my_only=true → admin sees only own actions (same as regular user)
  const myOnly = searchParams.get('my_only') === 'true';
  const isAdminView = role === 'admin' && !myOnly;

  const params = new URLSearchParams();
  params.set('user_id', userId);
  // Auth Gateway checks "admin=true" to enable show_all
  if (isAdminView) params.set('admin', 'true');
  for (const [key, value] of searchParams.entries()) {
    if (!['user_id', 'role', 'my_only', 'admin'].includes(key)) params.set(key, value);
  }

  try {
    const res = await fetch(
      `${gatewayUrl()}/v1/internal/actions?${params.toString()}`,
      { headers: { 'X-Service-Token': TOKEN }, cache: 'no-store' }
    );
    if (!res.ok) {
      return NextResponse.json({ actions: [], total: 0, page: 1, per_page: 50 }, { status: 200 });
    }
    const data = await res.json();
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ actions: [], total: 0, page: 1, per_page: 50 });
  }
}
