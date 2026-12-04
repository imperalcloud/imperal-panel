import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import Redis from 'ioredis';
import { redisAuth } from '@/lib/redis';
import { gwGet, gwPut } from '@/lib/auth-gateway';
import { redisHost } from "@/lib/endpoints";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  // Any authenticated user can read platform config (for assistant name/avatar display)
  try {
    const data = await gwGet('/v1/internal/config/platform/platform');
    return NextResponse.json(data?.config?.context_defaults || {});
  } catch {
    return NextResponse.json({});
  }
}

export async function PUT(req: NextRequest) {
  const session = await getSession();
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const body = await req.json();
  try {
    const res = await gwPut('/v1/internal/config/platform/platform', {
      config: { context_defaults: body }
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      return NextResponse.json({ error: err.detail || 'Failed to save' }, { status: res.status });
    }
    const data = await res.json();
    // Cache assistant info in Redis for fast reads (Hub + Panel)
    try {
      const r = new Redis({ host: redisHost(), port: parseInt(process.env.REDIS_PORT || '6379'), ...redisAuth(), db: 0, maxRetriesPerRequest: 1 });
      const assistantData = JSON.stringify({ name: body.assistant_name || 'Webbee', avatar: body.assistant_avatar || '' });
      await r.setex('imperal:platform:assistant', 86400, assistantData);
      r.disconnect();
    } catch {}
    return NextResponse.json(data);
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'Server error' }, { status: 500 });
  }
}


export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const patch = await req.json();
  // Read current config, merge, save
  try {
    const current = await gwGet('/v1/internal/config/platform/platform');
    const existing = current?.config?.context_defaults || {};
    const merged = { ...existing, ...patch };
    const res = await gwPut('/v1/internal/config/platform/platform', {
      config: { context_defaults: merged }
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      return NextResponse.json({ error: err.detail || 'Failed to save' }, { status: res.status });
    }
    // Cache assistant info in Redis
    try {
      const r = new Redis({ host: redisHost(), port: parseInt(process.env.REDIS_PORT || '6379'), ...redisAuth(), db: 0, maxRetriesPerRequest: 1 });
      await r.setex('imperal:platform:assistant', 86400, JSON.stringify({ name: merged.assistant_name || 'Webbee', avatar: merged.assistant_avatar || '' }));
      r.disconnect();
    } catch {}
    return NextResponse.json(merged);
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'Server error' }, { status: 500 });
  }
}
