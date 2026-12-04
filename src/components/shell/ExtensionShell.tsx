'use client';

import React, { useEffect, useRef, useCallback } from 'react';
import { useEvent } from '@/lib/use-events';
import { useRouter } from 'next/navigation';
import { Group, Panel, Separator, useDefaultLayout, type PanelImperativeHandle } from 'react-resizable-panels';
import type { UIAction } from '../declarative/types';
import { DeclarativeRenderer } from '../declarative/DeclarativeRenderer';
import { PanelHeader } from './PanelHeader';
import { useShellState } from './useShellState';
import type { ShellConfig, ShellUIData } from './types';

// Base viewport used for px→% conversion (SSR-safe, no window access)
const BASE_VIEWPORT = 1400;

// SSR-safe LayoutStorage: react-resizable-panels' useDefaultLayout defaults `storage`
// to global `localStorage`, which throws ReferenceError during Next.js SSR.
const SSR_SAFE_STORAGE = {
  getItem: (key: string): string | null => {
    try {
      return typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
    } catch {
      return null;
    }
  },
  setItem: (key: string, value: string): void => {
    try {
      if (typeof window !== 'undefined') window.localStorage.setItem(key, value);
    } catch {
      // ignore storage quota/privacy-mode errors
    }
  },
};

function pxToPercent(px?: number, fallback: number = 20): number {
  if (typeof px !== 'number' || isNaN(px) || px <= 0) return fallback;
  return Math.round((px / BASE_VIEWPORT) * 100 * 10) / 10;
}

// Collapsed panel shows a ~40px icon strip
const COLLAPSED_SIZE_PX = '40px';

interface Props {
  appId: string;
  config: ShellConfig;
  uiData: ShellUIData | null;
  children: React.ReactNode;
  leftSlot?: React.ReactNode;
  rightSlot?: React.ReactNode;
  onAction?: (action: UIAction) => void;
  /**
   * Called when the shell's refresh strategy determines panel data should be re-fetched.
   * Provided by ExtensionPage, triggers a new /call?function=get_panel_data request.
   */
  refetchPanelData?: () => void;
}

export function ExtensionShell({ appId, config, uiData, children, leftSlot, rightSlot, onAction, refetchPanelData }: Props) {
  const router = useRouter();
  const { leftCollapsed, rightCollapsed, setLeftCollapsed, setRightCollapsed } = useShellState();

  // Imperative handles, the library's collapse()/expand() preserve the panel's
  // pre-collapse size (expand() restores "the most recent size"). Driving
  // collapse via min/max prop swaps (the old approach) lost the size and left
  // layout artifacts, so we use the imperative API instead.
  const leftPanelRef = useRef<PanelImperativeHandle>(null);
  const rightPanelRef = useRef<PanelImperativeHandle>(null);

  const toggleLeft = useCallback(() => {
    const p = leftPanelRef.current;
    if (!p) return;
    // Optimistic flag flip, collapse()/expand() apply layout synchronously but
    // the onResize sync (syncLeft) only fires a render later via ResizeObserver,
    // which would leave the header/content briefly out of sync. syncLeft stays
    // as reconciliation (its functional update no-ops when it agrees).
    if (p.isCollapsed()) { p.expand(); setLeftCollapsed(false); }
    else { p.collapse(); setLeftCollapsed(true); }
  }, [setLeftCollapsed]);

  const toggleRight = useCallback(() => {
    const p = rightPanelRef.current;
    if (!p) return;
    if (p.isCollapsed()) { p.expand(); setRightCollapsed(false); }
    else { p.collapse(); setRightCollapsed(true); }
  }, [setRightCollapsed]);

  // Sync the collapsed flag from the library (handles both the toggle button
  // and drag-to-collapse). Functional update avoids re-render churn during drag.
  const syncLeft = useCallback(() => {
    const c = !!leftPanelRef.current?.isCollapsed();
    setLeftCollapsed((prev) => (prev === c ? prev : c));
  }, [setLeftCollapsed]);
  const syncRight = useCallback(() => {
    const c = !!rightPanelRef.current?.isCollapsed();
    setRightCollapsed((prev) => (prev === c ? prev : c));
  }, [setRightCollapsed]);

  const leftPanelCfg = config.panels?.left;
  const rightPanelCfg = config.panels?.right;

  // A side panel is visible when config exists AND (declarative data OR slot) exists for it
  // Right panel also shows when rightSlot is provided (e.g. chat moves right on centerOverlay)
  const showLeft = Boolean(leftPanelCfg && (uiData?.left || leftSlot));
  const showRight = Boolean(
    (rightPanelCfg && (uiData?.right || rightSlot)) || rightSlot
  );

  // The user's panel sizes, kept per extension in this browser and restored on the next open (one saved layout per
  // set of shown panels). Before 2026-11-08 they went to a gateway route that never existed and were never read back.
  const savedLayout = useDefaultLayout({
    id: `imperal-shell-${appId}`,
    panelIds: [...(showLeft ? ['shell-left'] : []), 'shell-chat', ...(showRight ? ['shell-right'] : [])],
    storage: SSR_SAFE_STORAGE,
  });

  // ── Reactivity: SSE events or interval-based panel refresh ──────────── #
  //
  // Supported refresh strategies from config:
  //   'manual', no auto-refresh
  //   'on_event:scope.action[,...]', re-fetch when any SSE event matches
  //   'on_event:action[,...]', re-fetch on bare action (any scope)
  //   'interval:30s', re-fetch every N seconds
  //
  // SSE event shape from backend (see backend event stream):
  //   { type: 'state_changed', scope: 'web-tools', action: 'scan.completed', ... }
  //
  // We subscribe via useEvent('*') (the multiplexed stream in use-events.ts)
  // instead of opening a fresh EventSource, avoids O(N-panels) duplicate
  // connections and matches the pattern chat/task/hub listeners use.
  const refetchRef = useRef(refetchPanelData);
  refetchRef.current = refetchPanelData;

  const eventMatchers = React.useMemo(() => {
    const refreshConfig = config.refresh;
    if (!refreshConfig || !refreshConfig.startsWith('on_event:')) return null;
    const parts = refreshConfig
      .replace('on_event:', '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    // Each declared event like 'scan.completed' matches either
    //   event.scope + '.' + event.action === 'scan.completed', qualified
    //   event.action === 'scan.completed', bare action
    //   event.scope === 'scan.completed', bare scope (rare)
    return new Set(parts);
  }, [config.refresh]);

  useEvent('*', React.useCallback((e: { scope?: string; action?: string }) => {
    if (!eventMatchers) return;
    const scope = e.scope || '';
    const action = e.action || '';
    const qualified = scope && action ? `${scope}.${action}` : '';
    if (
      (qualified && eventMatchers.has(qualified)) ||
      (action && eventMatchers.has(action)) ||
      (scope && eventMatchers.has(scope))
    ) {
      refetchRef.current?.();
    }
  }, [eventMatchers]));

  // Interval-based refresh retains its own effect since it does not use SSE.
  useEffect(() => {
    const refreshConfig = config.refresh;
    if (!refreshConfig || !refreshConfig.startsWith('interval:')) return;
    const raw = refreshConfig.replace('interval:', '').replace('s', '');
    const seconds = parseInt(raw, 10);
    if (seconds > 0) {
      const id = setInterval(() => refetchRef.current?.(), seconds * 1000);
      return () => clearInterval(id);
    }
  }, [config.refresh]);

  function handleAction(action: UIAction) {
    if (action.action === 'navigate' && action.path) {
      router.push(action.path);
      return;
    }
    if (action.action === 'open' && action.url) {
      window.open(action.url as string, '_blank', 'noopener,noreferrer');
      return;
    }
    if (action.action === 'send' && action.message) {
      window.dispatchEvent(
        new CustomEvent('shell:send', { detail: { message: action.message } })
      );
      return;
    }
    // 'call' and anything else, delegate to caller
    onAction?.(action);
  }

  // No panels at all → chat at 100%
  if (!showLeft && !showRight) {
    return (
      <div className="flex h-full w-full bg-app text-body overflow-hidden">
        {children}
      </div>
    );
  }

  const leftDefault = pxToPercent(leftPanelCfg?.default_width, 20);
  const leftMin = pxToPercent(leftPanelCfg?.min_width, 10);
  const leftMax = pxToPercent(leftPanelCfg?.max_width, 40);

  // Right panel: use config if available, otherwise sensible defaults for chat
  const rightDefault = pxToPercent(rightPanelCfg?.default_width, 22);
  const rightMin = pxToPercent(rightPanelCfg?.min_width, 15);
  const rightMax = pxToPercent(rightPanelCfg?.max_width, 35);

  const chatDefault =
    100 - (showLeft ? leftDefault : 0) - (showRight ? rightDefault : 0);

  return (
    <div className="flex h-full w-full bg-app text-body overflow-hidden">
      <Group
        orientation="horizontal"
        defaultLayout={savedLayout.defaultLayout}
        onLayoutChanged={savedLayout.onLayoutChanged}
        className="h-full w-full"
      >
        {/* ── Left panel ── */}
        {showLeft && leftPanelCfg && (
          <>
            <Panel
              id="shell-left"
              panelRef={leftPanelRef}
              defaultSize={`${leftDefault}%`}
              minSize={`${leftMin}%`}
              maxSize={`${leftMax}%`}
              collapsible
              collapsedSize={COLLAPSED_SIZE_PX}
              onResize={syncLeft}
              className="flex flex-col bg-app border-r border-gray-800/30 overflow-hidden"
            >
              <PanelHeader
                title={leftPanelCfg.title}
                iconName={leftPanelCfg.icon}
                side="left"
                collapsed={leftCollapsed}
                onToggle={toggleLeft}
              />
              {!leftCollapsed && (
                <div className="flex-1 overflow-y-auto overflow-x-auto min-h-0 min-w-0 ext-pane">
                  {uiData?.left ? (
                    <DeclarativeRenderer node={uiData.left} onAction={handleAction} />
                  ) : (
                    leftSlot
                  )}
                </div>
              )}
            </Panel>

            <Separator
              className="w-px bg-gray-800/30 hover:bg-blue-500/50 active:bg-blue-500 transition-colors cursor-col-resize"
            />
          </>
        )}

        {/* ── Center (chat) panel ── */}
        <Panel
          id="shell-chat"
          defaultSize={`${chatDefault}%`}
          minSize="20%"
          className="flex flex-col overflow-hidden"
        >
          {children}
        </Panel>

        {/* ── Right panel ── */}
        {showRight && (
          <>
            <Separator
              className="w-px bg-gray-800/30 hover:bg-blue-500/50 active:bg-blue-500 transition-colors cursor-col-resize"
            />

            <Panel
              id="shell-right"
              panelRef={rightPanelRef}
              defaultSize={`${rightDefault}%`}
              minSize={`${rightMin}%`}
              maxSize={`${rightMax}%`}
              collapsible
              collapsedSize={COLLAPSED_SIZE_PX}
              onResize={syncRight}
              className="flex flex-col bg-app border-l border-gray-800/30 overflow-hidden"
            >
              <PanelHeader
                title={rightPanelCfg?.title || 'Chat'}
                iconName={rightPanelCfg?.icon || 'MessageSquare'}
                side="right"
                collapsed={rightCollapsed}
                onToggle={toggleRight}
              />
              {!rightCollapsed && (
                <div className="flex-1 overflow-y-auto overflow-x-auto min-h-0 min-w-0 ext-pane">
                  {uiData?.right ? (
                    <DeclarativeRenderer node={uiData.right} onAction={handleAction} />
                  ) : (
                    rightSlot
                  )}
                </div>
              )}
            </Panel>
          </>
        )}
      </Group>
    </div>
  );
}
