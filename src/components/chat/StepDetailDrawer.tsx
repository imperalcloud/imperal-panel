'use client';
import { useEffect, useState } from 'react';
import SlideOver from '@/components/ui/SlideOver';

interface BoundedPreview { preview?: string; truncated?: boolean; total_bytes?: number }
interface StepDetail {
  ref?: string; app_id?: string; tool?: string; ok?: boolean;
  duration_ms?: number; tokens?: number; trace_id?: string;
  args?: BoundedPreview; result?: BoundedPreview;
}

function Preview({ title, p }: { title: string; p?: BoundedPreview }) {
  if (!p) return null;
  return (
    <div>
      <div className="text-[11px] uppercase tracking-wider text-gray-500 mb-1">
        {title}{p.truncated ? ` · truncated (${p.total_bytes} bytes total)` : ''}
      </div>
      <pre className="bg-app border border-gray-800 rounded-lg p-3 text-[12px] text-gray-300 whitespace-pre-wrap break-words max-h-64 overflow-y-auto">
        {p.preview || ''}
      </pre>
    </div>
  );
}

/** step drill-down drawer: PII-masked step detail from /api/activity/steps. */
export default function StepDetailDrawer({ refId, onClose }: {
  refId: string | null;
  onClose: () => void;
}) {
  const [data, setData] = useState<StepDetail | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle');

  useEffect(() => {
    if (!refId) { setData(null); setState('idle'); return; }
    let alive = true;
    setState('loading');
    fetch(`/api/activity/steps/${encodeURIComponent(refId)}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => { if (alive) { setData(d); setState('idle'); } })
      .catch(() => { if (alive) setState('error'); });
    return () => { alive = false; };
  }, [refId]);

  if (!refId) return null;
  return (
    <SlideOver
      open={!!refId}
      onClose={onClose}
      title="Step detail"
      subtitle={data ? `${data.app_id} · ${data.tool}` : undefined}
    >
      {state === 'loading' && <div className="text-sm text-gray-500">Loading…</div>}
      {state === 'error' && <div className="text-sm text-red-400">Detail unavailable (expired or not recorded).</div>}
      {data && (
        <div className="flex flex-col gap-4 text-sm">
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-gray-400">
            <span className={data.ok ? 'text-green-400' : 'text-red-400'}>{data.ok ? '✓ ok' : '✗ failed'}</span>
            <span>{((data.duration_ms || 0) / 1000).toFixed(1)}s</span>
            {data.tokens ? <span>{data.tokens} tok</span> : null}
            {data.trace_id ? <span className="text-gray-600">trace {data.trace_id}</span> : null}
          </div>
          <Preview title="Arguments" p={data.args} />
          <Preview title="Result" p={data.result} />
        </div>
      )}
    </SlideOver>
  );
}
