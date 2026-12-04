import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwFetch, gwPost, gwPatch } from '@/lib/auth-gateway';

export const dynamic = 'force-dynamic';

const COLLECTION = 'user_llm_config';
const EXTENSION_ID = '__llm__';

async function queryUserLlmDoc(userId: string, tenantId: string): Promise<{ id: string; data: any } | null> {
  const res = await gwPost(
    `/v1/internal/store/${COLLECTION}/query`,
    { user_id: userId, extension_id: EXTENSION_ID, tenant_id: tenantId, limit: 1 },
  );
  if (!res.ok) return null;
  const docs = await res.json();
  const list = Array.isArray(docs) ? docs : (docs?.items ?? []);
  return list.length > 0 ? list[0] : null;
}

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const userId = session.imperal_id || session.user_id;
  const tenantId = session.tenant_id || 'default';

  try {
    const [doc, systemConfig] = await Promise.all([
      queryUserLlmDoc(userId, tenantId),
      gwFetch('/v1/internal/config/llm')
        .then(async res => res.ok ? await res.json() : null)
        .catch(() => null),
    ]);
    const data = doc?.data ?? { enabled: false };
    // This route is available to every signed-in user, unlike the admin-only
    // config route. Expose only the effective platform model identity needed
    // for the "Use Platform Default" label — never a provider secret.
    const system_default = systemConfig?.provider || systemConfig?.model
      ? { provider: systemConfig.provider ?? '', model: systemConfig.model ?? '' }
      : undefined;
    return NextResponse.json({ ...data, ...(system_default ? { system_default } : {}) });
  } catch {
    return NextResponse.json({ enabled: false });
  }
}

export async function PUT(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const userId = session.imperal_id || session.user_id;
  const tenantId = session.tenant_id || 'default';

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const existing = await queryUserLlmDoc(userId, tenantId);

  let saveRes: Response;
  if (existing) {
    // Update existing doc
    saveRes = await gwPatch(
      `/v1/internal/store/${COLLECTION}/${existing.id}`,
      {
        extension_id: EXTENSION_ID,
        tenant_id: tenantId,
        data: body,
      },
    );
  } else {
    // Create new doc
    saveRes = await gwPost(
      `/v1/internal/store`,
      {
        extension_id: EXTENSION_ID,
        collection: COLLECTION,
        user_id: userId,
        tenant_id: tenantId,
        data: body,
      },
    );
  }

  if (!saveRes.ok) {
    const err = await saveRes.json().catch(() => ({}));
    return NextResponse.json({ error: err.detail || 'Failed to save' }, { status: saveRes.status });
  }

  // Invalidate the platform-side LLM config cache for this user
  try {
    await gwPost(`/v1/internal/config/llm/invalidate/${userId}`, {});
  } catch {
    // Non-fatal, invalidation is best-effort
  }

  return NextResponse.json({ ok: true });
}
