'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import AppIcon from '@/components/AppIcon';
import Tooltip from '@/components/chat/Tooltip';
import StartButton from '@/components/shell/StartButton';
import AppLaunchpad from './AppLaunchpad';
import NotificationBell from './NotificationBell';
import { isShortcutChord, shortcutHint, SHORTCUT_HINT_SSR } from '@/lib/platform';
import { resolvePinned } from '@/lib/pinned-apps';
import { useExtensions, type Extension } from '@/lib/shell/use-extensions';
import { usePinnedApps } from '@/lib/shell/use-pinned-apps';

interface Props {
  userId: string;
}

const ASSISTANT_CACHE_KEY = 'imperal:nav:data';

interface RailNavData {
  assistantEnabled: boolean;
  assistantName: string;
  /** Agency branding for the Start button; '' falls back to the Imperal mark. */
  logoSrc: string;
  logoAlt: string;
}

const RAIL_NAV_DEFAULTS: RailNavData = {
  assistantEnabled: true,
  assistantName: '',
  logoSrc: '',
  logoAlt: 'Imperal',
};

function readNavData(): RailNavData {
  if (typeof window === 'undefined') return RAIL_NAV_DEFAULTS;
  try {
    const raw = localStorage.getItem(ASSISTANT_CACHE_KEY);
    if (!raw) return RAIL_NAV_DEFAULTS;
    const data = JSON.parse(raw);
    // The Panel is dark-only today, so the dark logo wins when an agency set
    // one -- the same precedence the top bar uses, read from the same cache.
    return {
      assistantEnabled: data.assistantEnabled !== false,
      assistantName: data.assistantName || '',
      logoSrc: (data.logoDarkUrl || '').trim() || (data.logoUrl || '').trim() || '',
      logoAlt: data.agencyName || 'Imperal',
    };
  } catch {
    return RAIL_NAV_DEFAULTS;
  }
}

/**
 * The left rail: the user's dock.
 *
 * WHAT THIS FILE IS NOW: composition, and nothing else. It asks two hooks for
 * state, works out what belongs on screen, and renders. The pieces it used to
 * carry inline now live where they can be reasoned about -- and, in one case,
 * where a SECOND surface can finally reuse them:
 *
 *   @/lib/shell/use-extensions   loading + cache + freshness (SSE, install events)
 *   @/lib/shell/use-pinned-apps  the dock's own state, optimistic
 *   @/components/shell/StartButton  the one door, at the foot of the rail
 *   ./AppLaunchpad               everything you have, and everything you could
 *
 * THE RULE THE RAIL ENFORCES: it shows what the user PINNED, in their order.
 * Not "everything installed" -- that stops being a dock the moment someone has
 * a dozen apps. The full catalogue is one keystroke away in the launchpad.
 */
export default function ExtensionSidebar({ userId }: Props) {
  const pathname = usePathname();
  const { extensions, ready } = useExtensions();
  const { pinned, toggle: handleTogglePin } = usePinnedApps();

  const [launchpadOpen, setLaunchpadOpen] = useState(false);
  const [assistantEnabled, setAssistantEnabled] = useState(true);
  // Branding for the Start button. Read from the SAME nav cache the top bar
  // fills, so an agency's logo appears in both places or in neither.
  const [brand, setBrand] = useState({ logoSrc: '', logoAlt: 'Imperal' });

  // The chord for THIS machine, for the Start button's tooltip. Starts at the
  // SSR default and switches after mount: branching during render would make
  // the server HTML and the first client render disagree.
  const [hint, setHint] = useState(SHORTCUT_HINT_SSR);
  useEffect(() => setHint(shortcutHint('K')), []);

  // Whether the assistant exists at all, and the agency's mark: cached copy
  // first so the rail is not blank on render one.
  //
  // The rail no longer fetches the assistant's NAME or AVATAR. It used to, for
  // a tile it no longer draws -- the Hub moved to the top-left corner, where
  // the bar already loads that identity through useNavData. One fetch, one
  // owner.
  useEffect(() => {
    const nav = readNavData();
    setAssistantEnabled(nav.assistantEnabled);
    setBrand({ logoSrc: nav.logoSrc, logoAlt: nav.logoAlt });
  }, []);

  // Settings can flip the assistant off in another tab; the cache is the
  // channel that carries it here.
  useEffect(() => {
    const sync = () => {
      const nav = readNavData();
      setAssistantEnabled(nav.assistantEnabled);
      setBrand((b) =>
        b.logoSrc === nav.logoSrc && b.logoAlt === nav.logoAlt
          ? b
          : { logoSrc: nav.logoSrc, logoAlt: nav.logoAlt },
      );
    };
    const interval = setInterval(sync, 2000);
    return () => clearInterval(interval);
  }, []);

  // Global shortcut. A launcher you can only reach with the mouse is furniture.
  //
  // ONE chord per platform, not both: Cmd+K on macOS, Ctrl+K everywhere else.
  // The decision lives in @/lib/platform so the tooltip in the top bar cannot
  // promise a different key than this listener waits for.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isShortcutChord(e, 'k')) {
        e.preventDefault();
        setLaunchpadOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // The launcher BUTTON lives in the top bar, but the launchpad lives here --
  // next to the pin state it needs. The rail is `hidden md:flex`: hidden by
  // CSS, still MOUNTED, so this bridge works at every width including mobile,
  // where there is no rail on screen at all. That is why it is an event and
  // not a prop.
  useEffect(() => {
    const onToggle = () => setLaunchpadOpen((o) => !o);
    window.addEventListener('imperal:launchpad-toggle', onToggle);
    return () => window.removeEventListener('imperal:launchpad-toggle', onToggle);
  }, []);

  const closeLaunchpad = useCallback(() => setLaunchpadOpen(false), []);

  /**
   * What the rail shows: the user's pins, in their order, minus anything they
   * can no longer open. An app that was uninstalled or had access revoked
   * disappears on its own -- no migration, no tile that 404s when clicked.
   *
   * Pins resolve against EVERY accessible app, not just the user's own. The
   * launchpad now lists the platform's apps too, each with a pin control, so
   * restricting the resolve to non-system apps would accept a pin and then
   * silently refuse to draw it.
   */
  const railIds = useMemo(() => resolvePinned(pinned, extensions), [pinned, extensions]);
  const railApps = useMemo(() => {
    const byId = new Map(extensions.map((a) => [a.extension_id, a]));
    return railIds.map((id) => byId.get(id)).filter((a): a is Extension => !!a);
  }, [railIds, extensions]);

  const activeExtId = pathname.match(/^\/ext\/([^/]+)/)?.[1] || null;
  const totalItems = (assistantEnabled ? 1 : 0) + extensions.length;

  if (!ready || totalItems < 2) {
    /* The rail still draws, and it still carries the bell.
       An account with fewer than two apps has no tiles worth a rail -- but it
       receives notifications like everyone else, and the top bar no longer
       shows the bell on desktop. Leaving this branch empty would make alerts
       unreachable for exactly the newest users, who need them most. */
    return (
      <div className="hidden md:block h-full flex-shrink-0">
        <div data-shell-rail data-rail-ready={ready ? 'true' : 'false'} className="h-full bg-app border-r border-hair sidebar-chrome items-center">
          <div className="w-full flex flex-col items-center pt-1.5">
            <NotificationBell userId={userId} placement="rail" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* TWO elements, deliberately, and this is load-bearing.

          `.sidebar-chrome` (from @imperal/design-tokens) sets `display: flex`
          and lives in the SAME `@layer utilities` as Tailwind's `.hidden` --
          and the token stylesheet is imported AFTER tailwindcss in
          globals.css. Same layer, same specificity, later wins: put both
          classes on one element and `hidden` LOSES. Measured at 390px before
          this split: a 56px rail strip still occupying the phone screen.

          So visibility lives on the OUTER element and the rail's chrome on the
          INNER one. No !important, no specificity war -- the two rules simply
          stop competing for the same element. */}
      <div className="hidden md:block h-full flex-shrink-0">
        <div data-shell-rail data-rail-ready={ready ? 'true' : 'false'} className="h-full sidebar-chrome bg-app border-r border-hair items-center">
          {/* THE HEAD OF THE RAIL: notifications.

              The corner slot the Hub vacated is the most-looked-at pixel in
              the shell -- top-left is where the eye starts. Notifications are
              the one thing here that is genuinely time-critical, and in the
              top bar the bell sat in a row of small grey controls where an
              unread badge could go unseen for an hour. Put where the eye
              already lands, a red count cannot be missed.

              It keeps its own divider BELOW it because it is not an app: the
              rule is what stops it reading as the first pinned tile. */}
          <div className="w-full flex flex-col items-center pt-1.5 pb-1.5">
            <NotificationBell userId={userId} placement="rail" />
          </div>
          <div className="w-8 border-b border-hair mb-1.5" aria-hidden="true" />

        <div className="flex-1 min-h-0 w-full overflow-y-auto no-scrollbar flex flex-col items-center gap-2 py-1 px-1">
          {railApps.map((ext) => {
            const targetHref = ext.extension_id === 'marketplace' ? '/marketplace' : `/ext/${ext.extension_id}`;
            const isActive =
              ext.extension_id === 'marketplace'
                ? pathname.startsWith('/marketplace') || pathname.startsWith('/ext/marketplace')
                : ext.extension_id === activeExtId || pathname.startsWith(`/ext/${ext.extension_id}`);
            return (
              <Tooltip key={ext.extension_id} text={ext.display_name} side="right">
                <Link
                  prefetch={false}
                  href={targetHref}
                  className={`group relative w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-200 ease-out will-change-transform ${
                    isActive
                      ? 'bg-surface-2/90 border border-primary shadow-[0_0_12px_rgba(var(--imp-primary-rgb,59,130,246),0.25)] scale-105'
                      : 'bg-surface-1/60 border border-hair/80 hover:border-primary/50 hover:bg-surface-2/80 hover:scale-105 hover:shadow-sm'
                  }`}
                >
                  {/* Active indicator bar */}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute -left-1.5 w-1 h-5 rounded-r-full bg-primary shadow-[0_0_8px_var(--imp-color-primary)]"
                    />
                  )}
                  <AppIcon
                    appId={ext.extension_id}
                    displayName={ext.display_name}
                    className="w-5 h-5 transition-transform duration-200 group-hover:scale-110"
                  />
                </Link>
              </Tooltip>
            );
          })}
        </div>

        {/* The foot of the rail: ONE door, the width of the rail and the
            height of the composer beside it. What used to be here -- a system
            -apps menu and a dashed "+" -- both now live INSIDE the launchpad,
            where they have names and room. See StartButton for the geometry. */}
        <StartButton
          open={launchpadOpen}
          onToggle={() => setLaunchpadOpen((o) => !o)}
          logoSrc={brand.logoSrc || '/imperal-logo.svg'}
          logoAlt={brand.logoAlt}
          hint={hint}
        />
        </div>
      </div>

      <AppLaunchpad
        open={launchpadOpen}
        onClose={closeLaunchpad}
        apps={extensions}
        pinned={railIds}
        onTogglePin={handleTogglePin}
      />
    </>
  );
}
