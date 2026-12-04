'use client';

import { useState, useEffect, useRef, useMemo, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import SSEStatus from './SSEStatus';
import AutomationsBadge from './AutomationsBadge';
import MonitorBadge from './MonitorBadge';
import SystemClock from './SystemClock';
import NeuralOrb from './NeuralOrb';
import SystemMonitor from '@/components/tasks/SystemMonitor';
import BalanceCounter from '@/components/tasks/BalanceCounter';
import Tooltip from '@/components/chat/Tooltip';
import { TrayItem } from '@/components/tray/TrayItem';
import {
  TRAY_ZONE_ORDER,
  groupTrayByZone,
  type TrayContribution,
  type TrayZone,
} from '@/lib/ui-contributions';
import { useTrayNodes } from '@/lib/shell/use-tray-nodes';

interface Props {
  timezone: string;
  automationsCount: number;
  onTimezoneChange?: (tz: string) => void;
  confirmationEnabled?: boolean;
  canToggleConfirmation?: boolean;
  onConfirmationToggle?: () => void;
  /**
   * Tray items contributed by the user's installed extensions, already
   * normalised and access-filtered by `collectContributions`.
   */
  contributions?: TrayContribution[];
}

/**
 * One renderable tray entry, built-in or contributed.
 *
 * THE POINT OF THIS TYPE: the platform's own clock, gear and badges travel
 * through exactly the same descriptor as an extension's item — same zone,
 * same `order`, same sort. Before this, the built-ins were a hand-written
 * row of JSX and `@ext.tray` led nowhere at all, so "where does my icon go?"
 * had no answer an extension author could read.
 *
 * Built-ins take `order` below PLATFORM_ORDER_CEILING (100), which is the
 * SDK's documented default for contributions — so an extension that says
 * nothing lands after the furniture without having to know any of this.
 */
interface TrayEntry {
  id: string;
  zone: TrayZone;
  order: number;
  node: ReactNode;
}

/**
 * System Tray — the OS-style status strip in the Panel's top bar.
 *
 * Three zones, rendered left to right with a hairline between them:
 *
 *   status  — passive state you read (connection, automations, tasks, balance)
 *   actions — things you flip (2-step confirmation)
 *   system  — the platform's furniture (settings, clock)
 *
 * The separator only appears BETWEEN non-empty zones, so a user with no
 * contributed items sees no stray dividers, and a zone that gains its first
 * item grows a divider without anyone editing this file.
 */
export default function SystemTray({
  timezone,
  automationsCount,
  onTimezoneChange,
  confirmationEnabled = true,
  canToggleConfirmation = true,
  onConfirmationToggle,
  contributions,
}: Props) {
  const pathname = usePathname();
  const [monitorOpen, setMonitorOpen] = useState(false);
  const hoverTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Chat cards can ask for the task drawer from anywhere in the app.
  useEffect(() => {
    const handler = () => setMonitorOpen(true);
    window.addEventListener('imperal:open-task-drawer', handler);
    return () => window.removeEventListener('imperal:open-task-drawer', handler);
  }, []);

  // Timers are per-instance, so clearing on unmount avoids a stray setState
  // on an unmounted tray if the user navigates mid-hover.
  useEffect(() => () => {
    if (hoverTimeout.current) clearTimeout(hoverTimeout.current);
  }, []);

  const isSettings = pathname === '/settings';
  const isBilling = pathname === '/ext/billing';

  /**
   * Which apps have published their OWN tray item this session.
   *
   * THE HANDOVER PROBLEM. The automations counter and the credit balance are
   * moving out of this file and into the extensions that own them. Those are
   * two independently deployed things, so for some window -- possibly a long
   * one -- an account can be running a Panel that already dropped the
   * built-in beside a worker still serving an extension that has not yet
   * declared it, or the exact reverse.
   *
   * Deleting the built-in outright would leave a hole in the tray for
   * everyone on the older extension. Keeping it unconditionally would show
   * the SAME icon twice the moment the extension does declare it.
   *
   * So the built-in becomes a FALLBACK: the platform renders its version only
   * while the owning app is not publishing one. The contract wins the instant
   * it is honoured, in either deploy order, with nothing to coordinate.
   */
  /**
   * The live content behind each contributed icon.
   *
   * Until this existed the Panel rendered an extension's tray item as a bare
   * glyph -- `badge={null}`, `panel={null}` -- and never called the handler
   * the author wrote behind `@ext.tray`. An extension could ask for a spot in
   * the tray but could not put a number in it, which is precisely why the
   * platform's own counters had to stay hard-coded here.
   *
   * Called HERE, above the built-ins, because `publishedBy` now depends on
   * its answers: which built-in the platform keeps rendering is decided by
   * what the extensions actually served, so the question has to be asked
   * before it can be answered.
   */
  const { nodes: trayNodes, state: trayState, served: trayServed } = useTrayNodes(contributions ?? []);

  const publishedBy = useMemo(() => {
    /*
     * WHICH APPS ARE ACTUALLY SERVING THEIR TRAY ITEM -- not which ones
     * merely CLAIM one.
     *
     * This used to be built from the contribution list alone, i.e. from
     * `ui.tray` in the manifest. That was wrong in a way that cost the user
     * two working indicators: the manifest is published when the app is
     * REGISTERED, but the handler behind it only exists once that version is
     * DEPLOYED to the worker. Between those two moments the gateway answers
     *
     *     Function '__tray__balance' not found in 'billing'
     *
     * ...while the Panel, seeing the declaration, had already withdrawn its
     * own balance counter. Result: a grey glyph with no number, no colour and
     * no dropdown -- strictly worse than either the old built-in or the new
     * contribution.
     *
     * A claim is not a service. An app takes over its slot when it has
     * ANSWERED ('ready'), and the platform keeps the seat warm until then --
     * including forever, if that app is never deployed.
     */
    const live = new Set<string>();
    for (const c of contributions ?? []) {
      /*
       * 'ready' OR KNOWN-GOOD FROM LAST TIME.
       *
       * Waiting for a fresh answer on every page load is what the user sees
       * as "the old icon, then a second later the new one": the built-in is
       * correctly held until the extension replies, and the reply costs a
       * round-trip EVERY load. `trayServed` is the record of items that have
       * already proved they serve, so the wait is paid once per item instead
       * of once per load, and the handover stops being visible.
       *
       * An item that has never served is unaffected -- it still waits -- and
       * one that starts failing is dropped from the memory the moment it
       * fails, so the platform's own item comes straight back.
       */
      if (trayState[c.key] === 'ready' || trayServed.has(c.key)) live.add(c.appId);
    }
    return live;
  }, [contributions, trayState, trayServed]);

  const builtins: TrayEntry[] = useMemo(() => {
    /* Named and typed BEFORE it is filtered, deliberately. Chaining .filter()
       straight onto the literal makes TypeScript infer the array on its own
       and widen `zone` to plain `string` -- the annotation on `builtins` then
       checks the filter's RESULT, not the literal, so a typo in a zone name
       would stop being a compile error. */
    const all: TrayEntry[] = [
    {
      id: 'platform.neural_orb',
      zone: 'status',
      order: 5,
      node: <NeuralOrb />,
    },
    {
      id: 'platform.automations',
      zone: 'status',
      order: 20,
      node: <AutomationsBadge initialCount={automationsCount} />,
    },
    {
      id: 'platform.tasks',
      zone: 'status',
      order: 30,
      node: <MonitorBadge onClick={() => setMonitorOpen((v) => !v)} />,
    },
    {
      id: 'platform.balance',
      zone: 'status',
      order: 40,
      node: (
        <Tooltip text="Credit balance" side="bottom">
          <Link
            href="/ext/billing"
            className={`flex h-6 items-center justify-center rounded-md px-1 sm:px-1.5 transition-colors ${
              isBilling ? 'bg-surface-2' : 'hover:bg-surface-2'
            }`}
          >
            <BalanceCounter compact />
          </Link>
        </Tooltip>
      ),
    },
    {
      id: 'platform.confirmation',
      zone: 'actions',
      order: 10,
      node: (
        <Tooltip
          text={confirmationEnabled ? '2-Step Confirmation: ON' : '2-Step Confirmation: OFF'}
          side="bottom"
        >
          <button
            type="button"
            onClick={canToggleConfirmation ? onConfirmationToggle : undefined}
            disabled={!canToggleConfirmation}
            aria-pressed={confirmationEnabled}
            aria-label="2-Step Confirmation"
            className={`flex h-6 items-center justify-center rounded-md px-1 sm:px-1.5 transition-colors ${
              !canToggleConfirmation
                ? 'cursor-not-allowed opacity-40'
                : 'cursor-pointer hover:bg-surface-2'
            }`}
          >
            <svg
              className={`h-3.5 w-3.5 transition-colors ${
                confirmationEnabled ? 'text-primary' : 'text-subtle'
              }`}
              fill="currentColor"
              viewBox="0 0 24 24"
              aria-hidden
            >
              <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm0 2.18l7 3.12v4.7c0 4.83-3.13 9.37-7 10.5-3.87-1.13-7-5.67-7-10.5V6.3l7-3.12z" />
            </svg>
          </button>
        </Tooltip>
      ),
    },
    {
      id: 'platform.settings',
      zone: 'system',
      order: 10,
      node: (
        <Tooltip text="Settings" side="bottom">
          <Link
            href="/settings"
            aria-label="Settings"
            className={`flex h-6 items-center justify-center rounded-md px-1 sm:px-1.5 transition-colors ${
              isSettings ? 'bg-surface-2' : 'hover:bg-surface-2'
            }`}
          >
            <svg
              className={`h-3.5 w-3.5 transition-colors ${
                isSettings ? 'text-primary' : 'text-muted hover:text-body'
              }`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
              />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
              />
            </svg>
          </Link>
        </Tooltip>
      ),
    },
    {
      // Hidden below `sm`: the phone's own status bar already shows the time,
      // and the strip would otherwise overflow next to the logo.
      id: 'platform.clock',
      zone: 'system',
      order: 20,
      node: (
        <span className="hidden sm:flex">
          <Tooltip text="System Clock, click to change timezone" side="bottom">
            <SystemClock timezone={timezone} onTimezoneChange={onTimezoneChange} />
          </Tooltip>
        </span>
      ),
    },
    ];

    // The two that have owners. Everything else here -- the connection dot,
    // the task monitor, the confirmation switch, the clock, the gear -- is
    // platform furniture with no extension behind it, so it always renders.
    return all.filter((b) => {
      if (b.id === 'platform.automations') return !publishedBy.has('automations');
      if (b.id === 'platform.balance') return !publishedBy.has('billing');
      return true;
    });
  }, [
    automationsCount,
    confirmationEnabled,
    canToggleConfirmation,
    onConfirmationToggle,
    timezone,
    onTimezoneChange,
    isSettings,
    isBilling,
    publishedBy,
  ]);

  // Contributed items become entries of the same shape, then every zone is
  // sorted by (order, id) — one comparison for built-ins and extensions alike.
  const zones = useMemo(() => {
    const contributed = groupTrayByZone(contributions ?? []);
    const out = {} as Record<TrayZone, TrayEntry[]>;

    for (const zone of TRAY_ZONE_ORDER) {
      const entries: TrayEntry[] = builtins.filter((b) => b.zone === zone);

      for (const item of contributed[zone]) {
        /*
         * A CONTRIBUTED ITEM RENDERS ONLY ONCE IT IS READY.
         *
         * The rule used to be "render unless it FAILED", which meant a pending
         * item was drawn too -- while `publishedBy` (above) still counted the
         * platform's own counter as live, because the app had not answered yet.
         * For the length of that round-trip BOTH were on screen, and when the
         * answer landed the built-in vanished. The user saw the strip change
         * its mind on every page load: two icons, then one, in a different
         * shape. That is the flicker, and it was designed in.
         *
         * 'ready' is the only state where exactly one of the two is on screen,
         * and it is now free of the cost it used to carry: with `badge_style`
         * and the platform icon registry, a contributed item can look exactly
         * like the built-in it replaces, so the swap is invisible rather than
         * merely brief. Waiting a few hundred milliseconds for the real thing
         * beats showing a placeholder that is about to be replaced by
         * something that looks different.
         *
         * 'failed' keeps the built-in forever, which is what `publishedBy`
         * already decided -- no icon disappears because a worker is down.
         */
        /*
         * Mirror of `publishedBy` -- and it MUST stay a mirror. These two
         * decisions are one decision seen from opposite sides: this loop draws
         * the contributed item, that set withdraws the built-in it replaces.
         * If they ever disagree the strip shows both icons at once, or a hole
         * where an indicator should be.
         *
         * A remembered item renders from the FIRST render with its declared
         * icon, colour and badge style; only the value fills in when the
         * answer lands. That is a number appearing on a settled icon -- not
         * one icon being replaced by a different-looking one.
         */
        if (trayState[item.key] !== 'ready' && !trayServed.has(item.key)) continue;

        entries.push({
          // `key`, not `trayId`: two extensions may both call their item
          // "status", and a duplicate React key makes the renderer reuse the
          // wrong node when one of them unmounts.
          id: item.key,
          zone,
          order: item.order,
          node: (
            <TrayItem
              appId={item.appId}
              trayId={item.trayId}
              icon={item.icon}
              tooltip={item.tooltip}
              badgeStyle={item.badgeStyle}
              iconColor={item.iconColor}
              /*
               * The live answer first, then the REMEMBERED colour, and only
               * then the declaration.
               *
               * The middle term is what keeps a remembered item honest. An
               * item drawn from memory paints before any answer exists, and
               * the declaration it would otherwise fall back to is the
               * RESTING colour -- calm by definition. So an empty balance
               * came back grey on every remembered load and went red a
               * round-trip later: the same handover this memory exists to
               * remove. Last-served is the best available guess at what the
               * answer will be, and when it turns out wrong the live value
               * lands a moment later and corrects it.
               */
              liveIconColor={trayNodes[item.key]?.iconColor ?? trayServed.get(item.key) ?? null}
              badge={trayNodes[item.key]?.badge ?? null}
              panel={trayNodes[item.key]?.panel ?? null}
            />
          ),
        });
      }

      entries.sort((a, b) => (a.order - b.order) || a.id.localeCompare(b.id));
      out[zone] = entries;
    }
    return out;
    // `trayState` belongs here: the loop above SKIPS failed items, so the
    // strip has to be rebuilt when an item's state settles. Without it the
    // memo would read a stale state from its closure and a dead icon would
    // stay on screen for the life of the page.
  }, [builtins, contributions, trayNodes, trayState, trayServed]);

  const populated = TRAY_ZONE_ORDER.filter((zone) => zones[zone].length > 0);

  return (
    <>
      <div
        className="flex h-8 max-w-full sm:max-w-[min(70vw,32rem)] flex-nowrap items-center gap-0.5 sm:gap-1 rounded-full border border-white/[0.06] bg-surface-1/50 backdrop-blur-md px-1.5 sm:px-2 transition-all duration-200"
        role="group"
        aria-label="System tray"
      >
        {populated.map((zone, index) => (
          <div key={zone} className="flex items-center gap-0.5">
            {index > 0 && (
              <div className="mx-0.5 sm:mx-1 h-4 w-px shrink-0 bg-surface-3" aria-hidden />
            )}
            <div
              className="flex items-center gap-0.5 sm:gap-1.5"
              data-tray-zone={zone}
            >
              {zones[zone].map((entry) => (
                <span key={entry.id} className="flex items-center">
                  {entry.node}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>

      <SystemMonitor open={monitorOpen} onClose={() => setMonitorOpen(false)} />
    </>
  );
}
