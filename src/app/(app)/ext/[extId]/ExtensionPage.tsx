'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { ExtensionShell } from '@/components/shell';
import { PanelHeader } from '@/components/shell/PanelHeader';
import type { ShellConfig, ShellUIData } from '@/components/shell';
import type { UIAction, UINode } from '@/components/declarative/types';
import { DeclarativeRenderer } from '@/components/declarative/DeclarativeRenderer';
import { usePanelDiscovery } from '@/hooks/usePanelDiscovery';
import { useIsDesktop } from '@/hooks/useIsDesktop';
import ExtChatTabs from '@/components/chat/ExtChatTabs';
import MobileExtLayout from './MobileExtLayout';
import { Loader2 } from 'lucide-react';
import StripeTopUpModal from '@/components/billing/StripeTopUpModal';
import StripeSubscribeModal from '@/components/billing/StripeSubscribeModal';

// Federal v4.1.8: ConfigUI mirrors unified_config.ui (left/right/center).
// Each slot may carry center_overlay so the panel host renders declaratively
// without a hardcoded TS allowlist.
interface SlotConfig {
  panel_id: string;
  title: string;
  icon: string;
  default_width?: number;
  min_width?: number;
  max_width?: number;
  center_overlay?: boolean;
}

interface ConfigUI {
  panels?: {
    left?: SlotConfig;
    right?: SlotConfig;
    center?: SlotConfig;
  };
  refresh?: string;
}

function buildShellConfig(ui: ConfigUI): ShellConfig {
  const config: ShellConfig = { chat_position: 'center' };
  if (ui.panels) {
    config.panels = {};
    if (ui.panels.left) config.panels.left = { ...ui.panels.left } as any;
    if (ui.panels.right) config.panels.right = { ...ui.panels.right } as any;
    if (ui.panels.center) config.panels.center = { ...ui.panels.center } as any;
  }
  if (ui.refresh) config.refresh = ui.refresh;
  return config;
}

const EMPTY: ShellConfig = { chat_position: 'center' };

// Per-extension center promotion: the named side panel renders as the wide
// center column (via the existing overlay mechanism) and chat collapses to a
// fixed-width right rail. This map is the ONLY trigger, extensions not
// listed here keep the default layout untouched.
const EXT_CENTER_PANEL: Record<string, { panel: string; chatWidth: number }> = {
  'sharelock-v2': { panel: 'dashboard', chatWidth: 440 },
};

interface Props {
  extId: string; userId: string; userEmail: string; userRole: string;
  assistantName?: string; timezone?: string;
  initialConfigUI?: ConfigUI | null;
}

export default function ExtensionPage({ extId, userId, userEmail, userRole, assistantName, timezone, initialConfigUI }: Props) {
  const router = useRouter();
  const sendRef = useRef<((text: string) => void) | null>(null);
  // Seed from the SSR'd panel layout so the shell renders immediately on
  // nav; the client /config fetch below stays as a background refresh.
  const [config, setConfig] = useState<ShellConfig>(
    () => (initialConfigUI?.panels ? buildShellConfig(initialConfigUI) : EMPTY),
  );
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [checkoutPlan, setCheckoutPlan] = useState<{ plan: string; period: string } | null>(null);
  const isDesktop = useIsDesktop();


  // Config fetch
  useEffect(() => {
    fetch(`/api/extensions/${extId}/config`)
      .then(r => r.ok ? r.json() : null)
      .then((ui: ConfigUI | null) => {
        if (ui?.panels) setConfig(buildShellConfig(ui));
      })
      .catch(() => {});
  }, [extId]);

  // Redirect lapsed users to billing when the gateway returns 402.
  const handleSubscriptionRequired = useCallback((redirectUrl: string) => {
    router.push(redirectUrl);
  }, [router]);

  // Panel discovery
  const {
    leftPanel, rightPanel, centerOverlay,
    handlePanelAction, discovering, overlayKey, loading, missing, refreshAll,
  } = usePanelDiscovery(extId, config, handleSubscriptionRequired);

  const hasDiscoveredPanels = Boolean(leftPanel || rightPanel);

  // Center promotion (EXT_CENTER_PANEL): the configured panel's declarative
  // tree renders as the center overlay instead of its declared side slot.
  const promo = EXT_CENTER_PANEL[extId];
  const promoSlot: 'left' | 'right' | null =
    promo && config.panels?.right?.panel_id === promo.panel ? 'right'
    : promo && config.panels?.left?.panel_id === promo.panel ? 'left'
    : null;
  const promotedPanel = promoSlot === 'right' ? rightPanel : promoSlot === 'left' ? leftPanel : null;

  const overlayNode = centerOverlay ?? promotedPanel;
  const hasCenterOverlay = Boolean(centerOverlay) || promoSlot !== null;
  const chatWidth = promo?.chatWidth ?? 380;
  const configHasLeft = Boolean(config.panels?.left);
  const configHasRight = Boolean(config.panels?.right);

  // Ext tab label from already-fetched config, no extra request.
  const extName =
    config.panels?.left?.title ||
    config.panels?.center?.title ||
    extId.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  // Center-panel header (matches the left/right PanelHeader style). The center
  // shows whichever slot owns it: a promoted side panel, else the center slot.
  const centerCfg = promoSlot ? config.panels?.[promoSlot] : config.panels?.center;
  const centerTitle = centerCfg?.title;
  const centerIcon = centerCfg?.icon;

  // A center overlay (declared in config, promoted, or already active) owns the
  // layout and suppresses the right column. Don't flash a right-rail placeholder
  // while discovery confirms it; genuine 3-column exts (no center) still get one.
  const centerOverlayExpected = Boolean(config.panels?.center) || promoSlot !== null || hasCenterOverlay;

  // shell:send, wired to @chat slot in Phase 3; forwards an injected message
  // into the per-ext chat via sendRef.
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail?.message && sendRef.current) sendRef.current(detail.message);
    };
    window.addEventListener('shell:send', handler);
    return () => window.removeEventListener('shell:send', handler);
  }, []);

  const handleAction = useCallback((rawAction: any, maybePayload?: any) => {
    let action: any = rawAction;

    // Normalization for multi-arg calls e.g. onAction(aff.id, aff.payload) from MorphingCard / Liquid UI
    if (typeof rawAction === 'string') {
      if (maybePayload && typeof maybePayload === 'object' && maybePayload.action) {
        action = maybePayload;
      } else if (rawAction === 'view_users') {
        action = { action: 'call', function: '__panel__tools', params: { section: 'management', active: 'management' } };
      } else if (rawAction === 'view_audit') {
        action = { action: 'call', function: '__panel__tools', params: { section: 'audit', active: 'audit' } };
      } else if (rawAction === 'review_apps') {
        action = { action: 'call', function: '__panel__tools', params: { section: 'extensions', active: 'extensions' } };
      } else if (rawAction === 'review_payouts') {
        action = { action: 'call', function: '__panel__tools', params: { section: 'payouts', active: 'payouts' } };
      } else if (maybePayload && typeof maybePayload === 'object' && maybePayload.function) {
        action = { action: 'call', function: maybePayload.function, params: maybePayload.params || {} };
      } else {
        action = { action: 'call', function: rawAction, params: maybePayload || {} };
      }
    } else if (action && typeof action === 'object') {
      if (action.action === 'navigate' && (action.target || !action.path)) {
        const tgt = action.target || 'management';
        action = { action: 'call', function: '__panel__tools', params: { section: tgt, active: tgt } };
      }
    }

    if (!action) return;

    if (action.action === 'call' && action.function === '__topup__') { setTopUpOpen(true); return; }
    if (action.action === 'call' && action.function === '__checkout__') {
      const a = action as unknown as Record<string, unknown>;
      const params = (a.params || {}) as Record<string, unknown>;
      const plan = String(a.plan || params.plan || '');
      const period = String(a.period || params.period || 'monthly');
      if (plan) setCheckoutPlan({ plan, period });
      return;
    }
    if (action.action === 'open' && action.url) { window.open(action.url as string, '_blank'); return; }
    if (action.action === 'call' && action.function?.startsWith('__panel__')) { handlePanelAction(action); return; }
    if (action.action === 'call' && action.function) {
      handlePanelAction(action);
      return;
    }
    if (action.action === 'navigate' && action.path) { router.push(action.path); return; }
    if (action.action === 'send' && action.message && sendRef.current) { sendRef.current(action.message); window.dispatchEvent(new CustomEvent('imperal:focus-ext-chat')); return; }
  }, [handlePanelAction, router]);

  // ── Slots ──────────────────────────────────────────────────────── //
  // A promoted panel renders in the center, so its declared side slot stays
  // empty (otherwise it would render twice).
  let leftSlot: React.ReactNode = undefined;
  let rightSlot: React.ReactNode = undefined;

  if (promoSlot !== 'left') {
    if (leftPanel) {
      leftSlot = (
        <div className="relative h-full">
          {loading && <div className="absolute inset-0 bg-app/40 z-20 flex items-center justify-center pointer-events-none"><Loader2 className="w-4 h-4 text-blue-500 animate-spin" /></div>}
          <DeclarativeRenderer node={leftPanel} onAction={handleAction} />
        </div>
      );
    } else if (configHasLeft && !missing.left) {
      leftSlot = <div className="flex-1 flex items-center justify-center"><Loader2 className="w-5 h-5 text-blue-500 animate-spin" /></div>;
    }
  }

  if (promoSlot !== 'right') {
    if (rightPanel) {
      rightSlot = (
        <div className="relative h-full">
          {loading && <div className="absolute inset-0 bg-app/40 z-20 flex items-center justify-center pointer-events-none"><Loader2 className="w-4 h-4 text-blue-500 animate-spin" /></div>}
          <DeclarativeRenderer node={rightPanel} onAction={handleAction} />
        </div>
      );
    } else if (configHasRight && !centerOverlayExpected && !missing.right) {
      rightSlot = <div className="flex-1 flex items-center justify-center"><Loader2 className="w-5 h-5 text-blue-500 animate-spin" /></div>;
    }
  }

  // When a center overlay is active (email viewer, note detail, etc.), hide
  // the right panel so the overlay + chat get the full width. The chat wrapper
  // already collapses to a fixed rail on the right when hasCenterOverlay, and
  // any right-panel contextual data (accounts, details) would be a 4th column.
  if (hasCenterOverlay) {
    rightSlot = undefined;
  }

  // ── Mobile (< lg): chat-first + Panels sheet ─────────────────────── //
  // Only LOADED panels become sheet entries (center/main, then left, then
  // right), same suppression rules as the desktop slots above.
  const mobilePanels: { title?: string; icon?: string; node: UINode | null }[] = [];
  if (hasCenterOverlay && overlayNode) mobilePanels.push({ title: centerTitle, icon: centerIcon, node: overlayNode });
  if (config.panels?.left && promoSlot !== 'left' && leftPanel) mobilePanels.push({ title: config.panels.left.title, icon: config.panels.left.icon, node: leftPanel });
  if (config.panels?.right && promoSlot !== 'right' && !hasCenterOverlay && rightPanel) mobilePanels.push({ title: config.panels.right.title, icon: config.panels.right.icon, node: rightPanel });
  const hasPanels = Boolean(configHasLeft || configHasRight || config.panels?.center || promoSlot);

  const billingModal = extId === 'billing' ? (
    <>
      <StripeTopUpModal
        open={topUpOpen}
        onClose={() => setTopUpOpen(false)}
        onComplete={() => { setTopUpOpen(false); handlePanelAction({ action: 'call', function: '__panel__sidebar', params: {} }); }}
      />
      <StripeSubscribeModal
        open={!!checkoutPlan}
        plan={checkoutPlan?.plan || ''}
        period={checkoutPlan?.period || 'monthly'}
        onClose={() => setCheckoutPlan(null)}
        onComplete={() => {
          setCheckoutPlan(null);
          handlePanelAction({ action: 'call', function: '__panel__sidebar', params: {} });
          handlePanelAction({ action: 'call', function: '__panel__dashboard', params: {} });
        }}
      />
    </>
  ) : null;

  // Below lg → chat-first + Panels sheet. Until the media query resolves render
  // the chat-only mobile body (valid at any width) to avoid a desktop-shell
  // flash on phones / a hydration mismatch.
  if (!isDesktop) {
    return (
      <>
        <div className="h-full w-full">
          <MobileExtLayout
            extId={extId} extName={extName}
            userId={userId} userEmail={userEmail} userRole={userRole}
            assistantName={assistantName} timezone={timezone} sendRef={sendRef}
            hasPanels={hasPanels}
            panels={mobilePanels}
            onAction={handleAction}
            loading={loading}
            discovering={discovering}
          />
        </div>
        {billingModal}
      </>
    );
  }

  // ── Desktop (≥ lg): resizable 3-column shell ─────────────────────── //
  return (
    <>
    <ExtensionShell appId={extId} config={config} uiData={null} leftSlot={leftSlot} rightSlot={rightSlot} onAction={handleAction} refetchPanelData={refreshAll}>
      {/* Stable-wrapper pattern, both overlay wrapper and chat wrapper ALWAYS
          render so React keeps them at stable tree positions. The chat tabs'
          DOM element stays at the SAME tree position across overlay toggles →
          ChatClient / PageChatMount targets stable → never remount.

          When overlay active: flex row [overlay flex-1] [chat fixed rail].
          When no overlay:     chat fills full width. Class changes on wrappers
          only; the underlying chat mount is unchanged. */}
      <div className={hasCenterOverlay ? 'flex h-full w-full' : 'h-full w-full'}>
        {/* Overlay wrapper, always in tree, hidden when no overlay. In overlay
            mode it's a column: a PanelHeader (matching the side panels) above a
            padded (.ext-pane) scroll area. */}
        <div
          className={hasCenterOverlay ? 'flex flex-col flex-1 min-w-0 min-h-0 bg-gray-950' : 'hidden'}
          aria-hidden={!hasCenterOverlay}
        >
          {hasCenterOverlay && centerTitle && (
            <PanelHeader
              title={centerTitle}
              iconName={centerIcon || 'LayoutGrid'}
              side="left"
              collapsed={false}
              onToggle={() => {}}
              collapsible={false}
            />
          )}
          <div className="flex-1 min-h-0 overflow-y-auto ext-pane">
            {hasCenterOverlay && overlayNode ? (
              <DeclarativeRenderer key={centerOverlay ? overlayKey : 'promoted'} node={overlayNode} onAction={handleAction} />
            ) : hasCenterOverlay ? (
              <div className="h-full flex items-center justify-center"><Loader2 className="w-5 h-5 text-blue-500 animate-spin" /></div>
            ) : null}
          </div>
        </div>
        {/* Chat wrapper, always in tree; stable chat mount position */}
        <div
          className={hasCenterOverlay ? 'shrink-0 border-l border-border-subtle' : 'h-full w-full'}
          style={hasCenterOverlay ? { width: chatWidth } : undefined}
        >
          <ExtChatTabs extId={extId} extName={extName} userId={userId} userEmail={userEmail} userRole={userRole} assistantName={assistantName} timezone={timezone} sendRef={sendRef} />
        </div>
      </div>
    </ExtensionShell>
    {billingModal}
    </>
  );
}
