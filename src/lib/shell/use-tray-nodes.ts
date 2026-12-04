'use client';

import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import type { UINode } from '@/components/declarative/types';
import type { TrayContribution } from '@/lib/ui-contributions';
import { useEvent, type StateChangedEvent } from '@/lib/use-events';

/**
 * The LIVE content behind each contributed tray item: its badge, and the
 * dropdown it opens.
 */
export interface TrayNode {
  badge: UINode | null;
  panel: UINode | null;
  iconColor: string | null;
}

export type TrayState = 'pending' | 'ready' | 'failed';

export interface TrayNodes {
  nodes: Record<string, TrayNode>;
  state: Record<string, TrayState>;
  served: ReadonlyMap<string, string | null>;
}

const SERVED_KEY = 'imperal:tray:served';

function readServed(): Map<string, string | null> {
  if (typeof window === 'undefined') return new Map();
  try {
    const raw = window.localStorage.getItem(SERVED_KEY);
    const list = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) return new Map();
    const out = new Map<string, string | null>();
    for (const entry of list) {
      if (typeof entry === 'string') { out.set(entry, null); continue; }
      if (Array.isArray(entry) && typeof entry[0] === 'string') {
        const val = typeof entry[1] === 'string' ? entry[1] : null;
        out.set(entry[0], val);
      }
    }
    return out;
  } catch {
    return new Map();
  }
}

function writeServed(served: Map<string, string | null>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SERVED_KEY, JSON.stringify(Array.from(served.entries())));
  } catch {
    // Quota exceeded or private-browsing restrictions
  }
}

const REFRESH_MS = 30_000;

interface BatchResult {
  ui?: UINode | null;
  status?: string;
  error?: string | null;
}

interface SkeletonTrayItem {
  appId: string;
  icon: string;
  badge: UINode | null;
  panel: null;
}

function groupByApp(items: TrayContribution[]): Map<string, TrayContribution[]> {
  const byApp = new Map<string, TrayContribution[]>();
  for (const item of items) {
    const list = byApp.get(item.appId);
    if (list) list.push(item);
    else byApp.set(item.appId, [item]);
  }
  return byApp;
}

export function useTrayNodes(contributions: TrayContribution[] | undefined): TrayNodes {
  const [nodes, setNodes] = useState<Record<string, TrayNode>>({});
  const [state, setState] = useState<Record<string, TrayState>>({});
  const [served, setServed] = useState<Map<string, string | null>>(() => readServed());

  const signature = useMemo(
    () => (contributions ?? []).map((c) => c.key).sort().join('|'),
    [contributions],
  );

  const latest = useRef<TrayContribution[]>([]);
  latest.current = contributions ?? [];

  const loadRef = useRef<(() => Promise<void>) | null>(null);

  useEffect(() => {
    if (!signature) {
      setNodes({});
      setState({});
      return;
    }
    let alive = true;

    const markAll = (items: TrayContribution[], value: TrayState) => {
      setState((prev) => {
        const next = { ...prev };
        for (const i of items) next[i.key] = value;
        return next;
      });
      if (value !== 'failed') return;
      setServed((prev) => {
        const next = new Map(prev);
        let changed = false;
        for (const i of items) if (next.delete(i.key)) changed = true;
        if (!changed) return prev;
        writeServed(next);
        return next;
      });
    };

    const load = async () => {
      // 1. Concurrently fetch placeholder badge numbers from /api/placeholder/tray as platform fallback
      let skeletonMap = new Map<string, UINode | null>();
      try {
        const skelRes = await fetch('/api/skeleton/tray', { cache: 'no-store' });
        if (skelRes.ok) {
          const skelJson = await skelRes.json();
          if (Array.isArray(skelJson?.extensions)) {
            for (const item of skelJson.extensions as SkeletonTrayItem[]) {
              if (item?.appId) {
                skeletonMap.set(item.appId, item.badge ?? null);
              }
            }
          }
        }
      } catch {
        // Fail-soft: placeholder route error does not block direct batch calls
      }

      const byApp = groupByApp(latest.current);

      await Promise.all(
        Array.from(byApp.entries()).map(async ([appId, items]) => {
          try {
            const res = await fetch(`/api/extensions/${encodeURIComponent(appId)}/batch`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                calls: items.map((i) => ({ function: `__tray__${i.trayId}`, params: {} })),
              }),
            });

            if (!alive) return;

            let results: BatchResult[] | null = null;
            if (res.ok) {
              const parsed = await res.json();
              if (Array.isArray(parsed)) results = parsed;
            }

            const ready: Record<string, TrayNode> = {};
            const marks: Record<string, TrayState> = {};

            items.forEach((item, idx) => {
              const r = results ? results[idx] : null;
              const ui = r?.ui;

              if (ui && r?.status !== 'error') {
                ready[item.key] = splitTrayUi(ui);
                marks[item.key] = 'ready';
              } else if (skeletonMap.has(appId)) {
                // FALLBACK: extension does not declare custom __tray__ handler,
                // but platform placeholder has badge data for it (or zero count).
                const skelBadge = skeletonMap.get(appId) ?? null;
                ready[item.key] = {
                  badge: skelBadge,
                  panel: null,
                  iconColor: null,
                };
                marks[item.key] = 'ready';
              } else {
                marks[item.key] = 'failed';
              }
            });

            setNodes((prev) => ({ ...prev, ...ready }));
            setState((prev) => ({ ...prev, ...marks }));

            setServed((prev) => {
              const next = new Map(prev);
              let changed = false;
              for (const [key, mark] of Object.entries(marks)) {
                if (mark === 'ready') {
                  const colour = ready[key]?.iconColor ?? null;
                  if (!next.has(key) || next.get(key) !== colour) {
                    next.set(key, colour);
                    changed = true;
                  }
                }
                if (mark === 'failed' && next.delete(key)) { changed = true; }
              }
              if (!changed) return prev;
              writeServed(next);
              return next;
            });
          } catch {
            // If network fails to batch endpoint, still check skeletonMap fallback
            if (!alive) return;
            const ready: Record<string, TrayNode> = {};
            const marks: Record<string, TrayState> = {};

            items.forEach((item) => {
              if (skeletonMap.has(appId)) {
                ready[item.key] = {
                  badge: skeletonMap.get(appId) ?? null,
                  panel: null,
                  iconColor: null,
                };
                marks[item.key] = 'ready';
              } else {
                marks[item.key] = 'failed';
              }
            });

            if (Object.keys(ready).length > 0) {
              setNodes((prev) => ({ ...prev, ...ready }));
              setState((prev) => ({ ...prev, ...marks }));
            } else {
              markAll(items, 'failed');
            }
          }
        }),
      );
    };

    loadRef.current = load;
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [signature]);

  // Reactive invalidation: listen to SSE placeholder events
  const onSkeletonEvent = useCallback((event: StateChangedEvent) => {
    if (loadRef.current) {
      loadRef.current();
    }
  }, []);

  useEvent('skeleton', onSkeletonEvent);

  return { nodes, state, served };
}

export function splitTrayUi(ui: UINode): TrayNode {
  if (ui?.type === 'TrayResponse') {
    const p = ui.props ?? {};
    return {
      badge: (p.badge as UINode) ?? null,
      panel: (p.panel as UINode) ?? null,
      iconColor: typeof p.icon_color === 'string' ? p.icon_color : null,
    };
  }

  if (ui?.type === 'Badge') return { badge: ui, panel: null, iconColor: null };

  const anyUi = ui as any;
  if (anyUi?.type === 'Stack' && Array.isArray(anyUi.children)) {
    const badgeIdx = anyUi.children.findIndex((c: any) => c?.type === 'Badge');
    if (badgeIdx !== -1) {
      const badge = anyUi.children[badgeIdx];
      const rest = anyUi.children.filter((_: any, idx: number) => idx !== badgeIdx);
      const panel =
        rest.length === 1
          ? rest[0]
          : rest.length > 1
          ? { type: 'Stack', props: anyUi.props, children: rest }
          : null;
      return { badge, panel, iconColor: null };
    }
  }

  return { badge: null, panel: ui, iconColor: null };
}
