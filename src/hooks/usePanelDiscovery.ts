'use client';

/**
 * Panel Discovery, federal v4.1.8 contract.
 *
 * Three slot kinds: left, right, center. center renders as the overlay
 * (chat shifts to 380px right rail) when the extension declares
 * @ext.panel(slot="center", center_overlay=True). Routing is declarative
 * panel_id + center_overlay flag come from unified_config; no hardcoded
 * TS allowlist for v4.1.8+ extensions.
 *
 * After every non-panel action the host re-fetches everything that's been
 * discovered, left, right AND center, so server-side state changes
 * propagate to all visible slots. refresh_panels=[id] is targeted; an
 * empty/missing field falls back to refreshAll().
 */

import { useState, useCallback, useEffect, useRef } from 'react';
import type { ShellConfig } from '@/components/shell/types';
import type { UINode } from '@/components/declarative/types';
import { mergeListItems } from './mergeListItems';
import { getCachedSkeleton, setCachedSkeleton } from '@/lib/skeleton-cache';

export interface PanelDiscoveryResult {
  leftPanel: UINode | null;
  rightPanel: UINode | null;
  centerOverlay: UINode | null;
  handlePanelAction: (action: PanelAction) => Promise<void>;
  discovering: boolean;
  overlayKey: number;
  loading: boolean;
  // Slots whose __panel__ returned no ui during discovery (panel removed/renamed
  // in code but still configured), lets the host avoid a perpetual spinner.
  missing: { left?: boolean; right?: boolean; center?: boolean };
  refreshAll: () => Promise<void>;
}

export interface PanelAction {
  action: 'call' | 'navigate' | 'send' | 'open';
  function?: string;
  params?: Record<string, unknown>;
  path?: string;
  message?: string;
  url?: string;
  confirm?: string;
}

const LOADING_NODE: UINode = { type: 'Loading', props: { message: 'Loading...', variant: 'spinner' } };

function isReadOp(fn: string): boolean {
  if (fn === 'get_oauth_url') return false;
  return fn.startsWith('get_') || fn.startsWith('list_') || fn.startsWith('test_')
    || fn === 'system_health' || fn === 'effective_scopes' || fn === 'check_permission';
}

// Federal v4.1.8: declarative center_overlay flag from unified_config.
// Legacy fallback covers pre-v4.1.8 extensions (mail, notes) that haven't
// been redeployed since the SDK migration.
function isCenterOverlay(
  pid: string,
  p: Record<string, unknown>,
  panelsConfig?: Record<string, { panel_id?: string; center_overlay?: boolean } | undefined | null>,
): boolean {
  if (panelsConfig) {
    for (const slotEntry of Object.values(panelsConfig)) {
      if (slotEntry?.panel_id === pid && slotEntry?.center_overlay === true) {
        return true;
      }
    }
  }
  return (pid === 'email_viewer' && !!p.message_id)
      || pid === 'compose'
      || (pid === 'editor' && !!p.note_id)
      || pid === 'workshop';
}

function shouldClearOverlay(pid: string, p: Record<string, unknown>): boolean {
  return pid === 'accounts' || pid === 'inbox'
    || (pid === 'email_viewer' && !p.message_id) || (pid === 'editor' && !p.note_id);
}

function isDestructive(fn: string): boolean {
  return fn.includes('delete') || fn.includes('archive') || fn.includes('trash') || fn.includes('empty_trash');
}

function extractIds(p: Record<string, unknown>): string[] {
  const ids: string[] = [];
  if (p.note_id) ids.push(String(p.note_id));
  if (p.rule_id) ids.push(String(p.rule_id));
  if (p.message_id) ids.push(String(p.message_id));
  if (Array.isArray(p.message_ids)) ids.push(...p.message_ids.map(String));
  return ids;
}

function removeFromTree(node: UINode, ids: Set<string>): UINode {
  if (!node || ids.size === 0) return node;
  if (node.type === 'List' && Array.isArray(node.props?.items)) {
    const filtered = (node.props.items as any[]).filter(it => {
      const ip = it.type === 'ListItem' && it.props ? it.props : it;
      return !ids.has(String(ip.id ?? ''));
    });
    if (filtered.length === node.props.items.length) return node;
    return { ...node, props: { ...node.props, items: filtered } };
  }
  if (Array.isArray(node.props?.children)) {
    let changed = false;
    const nc = (node.props.children as UINode[]).map(c => { const u = removeFromTree(c, ids); if (u !== c) changed = true; return u; });
    return changed ? { ...node, props: { ...node.props, children: nc } } : node;
  }
  return node;
}

function showToast(message: string, type: 'success' | 'error' | 'info' = 'success') {
  window.dispatchEvent(new CustomEvent('shell:toast', { detail: { message, type } }));
}

export function usePanelDiscovery(
  extId: string,
  config?: ShellConfig,
  onSubscriptionRequired?: (redirectUrl: string) => void,
): PanelDiscoveryResult {
  const [leftPanel, setLeftPanel] = useState<UINode | null>(null);
  const [rightPanel, setRightPanel] = useState<UINode | null>(null);
  const [centerOverlay, setCenterOverlay] = useState<UINode | null>(null);
  const [discovering, setDiscovering] = useState(false);
  const [overlayKey, setOverlayKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const [missing, setMissing] = useState<{ left?: boolean; right?: boolean; center?: boolean }>({});

  const paramsRef = useRef<Record<string, Record<string, unknown>>>({});
  const discoveredRef = useRef<Set<string>>(new Set());
  const autoOpenedRef = useRef(false);
  const fetchedKeyRef = useRef('');
  // One counter per slot, raised by every request made for that slot. An answer
  // is drawn only while its request is still the slot's newest one. Without it
  // the LAST answer to arrive won, whatever was asked last: a panel render takes
  // seconds, so the first load of an extension (or an earlier click) landed
  // after the page the person had just opened and put the main page back
  // (owner, 2026-11-23: "открывает нужную страницу, а потом сразу возвращается
  // на основную страницу плагина").
  const seqRef = useRef<Record<'left' | 'right' | 'center', number>>({ left: 0, right: 0, center: 0 });

  const leftId = config?.panels?.left?.panel_id || '';
  const rightId = config?.panels?.right?.panel_id || '';
  const centerId = config?.panels?.center?.panel_id || '';

  // Resolve which slot a bare panel_id belongs to. Falls back to 'right'
  // for unknown ids so callPanel always has a sink (legacy extensions).
  const slotFor = useCallback((panelId: string): 'left' | 'right' | 'center' => {
    if (panelId === leftId) return 'left';
    if (panelId === centerId) return 'center';
    return 'right';
  }, [leftId, rightId, centerId]);

  // Single-panel fetch, supports left, right, AND center slots.
  // Optimistic Zero-Latency Placeholder loading: instant render from local cache,
  // then background revalidation against server.
  const callPanel = useCallback(async (
    panelId: string,
    params: Record<string, unknown>,
    slot: 'left' | 'right' | 'center',
    append = false,
  ) => {
    const prev = paramsRef.current[panelId] || {};
    const merged = { ...prev, ...params };
    paramsRef.current[panelId] = merged;
    const mine = ++seqRef.current[slot];

    // Cache key incorporates extId, panelId and parameters
    const cacheKey = `panel:${extId}:${panelId}:${JSON.stringify(merged)}`;
    if (!append) {
      const cached = getCachedSkeleton<{ ui: UINode }>(cacheKey);
      if (cached?.data?.ui) {
        discoveredRef.current.add(panelId);
        if (slot === 'center') {
          setCenterOverlay(cached.data.ui);
          setOverlayKey(k => k + 1);
        } else {
          const setter = slot === 'left' ? setLeftPanel : setRightPanel;
          setter(cached.data.ui);
        }
      }
    }

    try {
      const t0 = performance.now();
      const r = await fetch(`/api/extensions/${extId}/call`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ function: `__panel__${panelId}`, params: merged }),
      });
      if (!r.ok) return;
      const d = await r.json();
      console.log(`[panel] ${panelId} → ${slot} in ${Math.round(performance.now() - t0)}ms`);
      if (!d?.ui) return;
      
      // Update cache
      if (!append) {
        setCachedSkeleton(cacheKey, { ui: d.ui });
      }

      discoveredRef.current.add(panelId);
      // a newer request for this slot went out meanwhile: this answer is old
      if (seqRef.current[slot] !== mine) return;
      if (slot === 'center') {
        setCenterOverlay(d.ui);
        setOverlayKey(k => k + 1);
        return;
      }
      const setter = slot === 'left' ? setLeftPanel : setRightPanel;
      setter(append ? (ex => ex ? mergeListItems(ex, d.ui) : d.ui) : d.ui);
    } catch {}
  }, [extId]);

  // Re-fetch every panel that's been discovered. Used after a mutating
  // action returns success, keeps left/right/center all in sync with
  // server-side state.
  const refreshAll = useCallback(async () => {
    const ps = Array.from(discoveredRef.current);
    if (ps.length > 0) {
      await Promise.allSettled(ps.map(p => callPanel(p, {}, slotFor(p))));
    }
  }, [callPanel, slotFor]);

  // ── Action handler ──────────────────────────────────────────────── //
  const handlePanelAction = useCallback(async (action: any) => {
    // ICNLI Affordance / Navigate normalization
    if (typeof action === 'string') {
      if (action === 'view_users') action = { action: 'call', function: '__panel__tools', params: { section: 'management', active: 'management' } };
      else if (action === 'view_audit') action = { action: 'call', function: '__panel__tools', params: { section: 'audit', active: 'audit' } };
      else if (action === 'review_apps') action = { action: 'call', function: '__panel__tools', params: { section: 'extensions', active: 'extensions' } };
      else if (action === 'review_payouts') action = { action: 'call', function: '__panel__tools', params: { section: 'payouts', active: 'payouts' } };
      else action = { action: 'call', function: action, params: {} };
    }
    if (action && action.action === 'navigate') {
      const tgt = action.target || action.path;
      if (tgt) {
        action = { action: 'call', function: '__panel__tools', params: { section: tgt, active: tgt } };
      }
    }
    // Opt-in confirmation: any action carrying a `confirm` string must be confirmed
    // first (mirrors DList's per-item confirm). Prevents accidental charges/changes.
    if (action.confirm && !window.confirm(action.confirm)) return;
    if (action.action === 'open' && action.url) { window.open(action.url, '_blank'); return; }

    if (action.action === 'call' && action.function?.startsWith('__panel__')) {
      const pid = action.function.replace('__panel__', '');
      const p = (action.params || {}) as Record<string, unknown>;

      if (isCenterOverlay(pid, p, config?.panels)) {
        setCenterOverlay(LOADING_NODE); setOverlayKey(k => k + 1);
        await callPanel(pid, p, 'center');
        // Re-sync sidebar so selected highlight follows the active center scope.
        // Pass through *_id / app_id / section / active params; server-side
        // state already tracks selection (e.g. set_selected_app, current section).
        if (leftId) {
          const ctx: Record<string, unknown> = {};
          if (p.note_id) ctx.active_note_id = p.note_id;
          if (p.message_id) ctx.active_message_id = p.message_id;
          if (p.app_id) ctx.selected_app = p.app_id;
          if (p.section) ctx.section = p.section;
          if (p.active) ctx.active = p.active;
          callPanel(leftId, ctx, 'left');
        }
        return;
      }

      if (shouldClearOverlay(pid, p)) setCenterOverlay(null);
      setLoading(true);
      const slot = slotFor(pid);
      await callPanel(pid, p, slot, !!p.cursor);
      if (slot === 'left' && rightId && (p.section || p.active)) {
        await callPanel(rightId, { section: (p.section || p.active) as string }, 'right');
      }
      setLoading(false);
      return;
    }

    if (action.action === 'call' && action.function) {
      const fn = action.function;
      const p = action.params || {};
      const ids = extractIds(p);
      const optimistic = isDestructive(fn) && ids.length > 0;

      if (optimistic) {
        const idSet = new Set(ids);
        setLeftPanel(prev => prev ? removeFromTree(prev, idSet) : prev);
        setRightPanel(prev => prev ? removeFromTree(prev, idSet) : prev);
      }
      if (!optimistic) setLoading(true);

      try {
        const r = await fetch(`/api/extensions/${extId}/call`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ function: fn, params: p }),
        });
        if (r.status === 402) {
          const data = await r.json().catch(() => ({}));
          if (data?.subscriptionRequired) {
            if (onSubscriptionRequired) {
              onSubscriptionRequired(data?.redirectUrl || '/ext/billing');
            }
          } else {
            // Genuine non-billing 402 (e.g. a per-action limit), the BFF
            // already threaded the real detail through; surface it instead
            // of silently doing nothing, mirroring the status:'error' toast
            // below.
            showToast(`Error: ${data?.message || data?.error || 'This action is currently unavailable.'}`, 'error');
            if (optimistic) await refreshAll();
          }
          setLoading(false);
          return;
        }
        if (r.ok) {
          const res = await r.json();
          if (res?.status === 'error') {
            showToast(`Error: ${res.error}`, 'error');
            if (optimistic) await refreshAll();
          } else {
            if (res?.data?.auth_url) window.open(res.data.auth_url, 'oauth_popup', 'width=600,height=700,popup=yes');
            const summary = res?.summary || res?.data?.summary;
            if (summary) {
              showToast(summary, 'success');
            } else if (!isReadOp(fn)) {
              const label = fn.replace(/_/g, ' ');
              showToast(`✓ ${label}`, 'success');
            }
            const rt = res?.data?.refresh_panels ?? res?.refresh_panels;
            if (Array.isArray(rt)) {
              if (rt.length > 0) {
                // Targeted refresh: each panel_id resolves to its declared slot.
                // Center panel_ids correctly route to setCenterOverlay; left/right
                // routes to their respective setters.
                await Promise.all(rt.map((p2: string) => callPanel(p2, {}, slotFor(p2))));
              }
            } else if (!optimistic) {
              await refreshAll();
            } else {
              refreshAll();
            }
          }
        } else { if (optimistic) await refreshAll(); }
      } catch { if (optimistic) await refreshAll(); }
      setLoading(false);
    }
  }, [extId, leftId, rightId, callPanel, refreshAll, slotFor, config?.panels, onSubscriptionRequired]);

  // Auto-open
  useEffect(() => {
    if (discovering || autoOpenedRef.current || centerOverlay || !leftPanel) return;
    const aa = (leftPanel as any)?.props?.auto_action;
    if (aa?.action === 'call' && aa?.function) { autoOpenedRef.current = true; handlePanelAction(aa); }
  }, [leftPanel, discovering, centerOverlay, handlePanelAction]);

  // ── Discovery: batch fetch left+right+center in ONE HTTP round-trip ──── //
  useEffect(() => {
    if (!extId || (!leftId && !rightId && !centerId)) return;
    const key = `${extId}:${leftId}:${rightId}:${centerId}`;
    if (fetchedKeyRef.current === key) return;
    fetchedKeyRef.current = key;

    paramsRef.current = {};
    discoveredRef.current = new Set();
    autoOpenedRef.current = false;
    // The first load is a request for every slot: answers still on their way
    // (another extension's, an earlier load's) are old from here on, and this
    // load's own answer is old for a slot the person uses before it arrives.
    seqRef.current = { left: seqRef.current.left + 1, right: seqRef.current.right + 1, center: seqRef.current.center + 1 };
    const seq0 = { ...seqRef.current };
    setCenterOverlay(null);
    setLeftPanel(null);
    setRightPanel(null);
    setMissing({});
    setDiscovering(true);

    if (leftId) discoveredRef.current.add(leftId);
    if (rightId) discoveredRef.current.add(rightId);
    if (centerId) discoveredRef.current.add(centerId);

    // Zero-latency optimistic placeholder restore from memory cache (0ms render)
    if (leftId) {
      const c = getCachedSkeleton<{ ui: UINode }>(`panel:${extId}:${leftId}:{}`);
      if (c?.data?.ui) setLeftPanel(c.data.ui);
    }
    if (rightId) {
      const c = getCachedSkeleton<{ ui: UINode }>(`panel:${extId}:${rightId}:{}`);
      if (c?.data?.ui) setRightPanel(c.data.ui);
    }
    if (centerId) {
      const c = getCachedSkeleton<{ ui: UINode }>(`panel:${extId}:${centerId}:{}`);
      if (c?.data?.ui) {
        setCenterOverlay(c.data.ui);
        setOverlayKey(k => k + 1);
      }
    }

    const calls: { function: string; params: Record<string, unknown> }[] = [];
    if (leftId) calls.push({ function: `__panel__${leftId}`, params: {} });
    if (rightId) calls.push({ function: `__panel__${rightId}`, params: {} });
    if (centerId) calls.push({ function: `__panel__${centerId}`, params: {} });

    const t0 = performance.now();
    fetch(`/api/extensions/${extId}/batch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ calls }),
    })
      .then(r => r.ok ? r.json() : [])
      .then((results: any[]) => {
        let idx = 0;
        const miss: { left?: boolean; right?: boolean; center?: boolean } = {};
        if (leftId) {
          if (results[idx]?.ui) {
            if (seqRef.current.left === seq0.left) setLeftPanel(results[idx].ui);
            setCachedSkeleton(`panel:${extId}:${leftId}:{}`, { ui: results[idx].ui });
          } else { miss.left = true; }
          idx++;
        }
        if (rightId) {
          if (results[idx]?.ui) {
            if (seqRef.current.right === seq0.right) setRightPanel(results[idx].ui);
            setCachedSkeleton(`panel:${extId}:${rightId}:{}`, { ui: results[idx].ui });
          } else { miss.right = true; }
          idx++;
        }
        if (centerId) {
          if (results[idx]?.ui) {
            if (seqRef.current.center === seq0.center) {
              setCenterOverlay(results[idx].ui);
              setOverlayKey(k => k + 1);
            }
            setCachedSkeleton(`panel:${extId}:${centerId}:{}`, { ui: results[idx].ui });
          } else { miss.center = true; }
        }
        setMissing(miss);
        console.log(`[discovery] ${extId} batch in ${Math.round(performance.now() - t0)}ms`);
      })
      .catch(() => {})
      .finally(() => setDiscovering(false));
  }, [extId, leftId, rightId, centerId]);

  return { leftPanel, rightPanel, centerOverlay, handlePanelAction, discovering, overlayKey, loading, missing, refreshAll };
}
