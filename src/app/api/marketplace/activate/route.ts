import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { activateExtension, deactivateExtension } from '@/lib/registry';

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { ext_id, action } = await req.json();
  if (!ext_id) return NextResponse.json({ error: 'ext_id required' }, { status: 400 });
  if (action === 'deactivate') {
    await deactivateExtension(session.numeric_id, ext_id);
    return NextResponse.json({ success: true });
  }
  const result = await activateExtension(session.numeric_id, ext_id);
  return NextResponse.json(result);
}
