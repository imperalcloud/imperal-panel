'use client';
import { useState, useRef, useEffect, useMemo } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import SystemTray from './SystemTray';
import NotificationBell from './NotificationBell';
import MobileDrawer from '@/components/chat/MobileDrawer';
import { ThemeToggle } from '@/components/shell/ThemeToggle';
import HubButton from '@/components/shell/HubButton';
import Tooltip from '@/components/chat/Tooltip';
import UserMenuContributions from './UserMenuContributions';
import WorkspaceSwitcher from './WorkspaceSwitcher';
import { groupMenuBySection } from '@/lib/ui-contributions';
import { useNavData } from '@/lib/shell/use-nav-data';

interface Props {
  userEmail: string;
  isAdmin: boolean;
  userRole?: string;
  userId: string;
}

/**
 * The top bar.
 *
 * WHAT THIS FILE IS NOW: composition. It owns the two things that are
 * genuinely its own -- whether the user menu and the mobile drawer are open --
 * and asks a hook for everything else.
 *
 * It used to also own ~140 lines of data plumbing: a localStorage cache, six
 * parallel fetches, an optimistic settings toggle and a cross-tab listener,
 * all interleaved with the JSX that draws the bar. That lived here for the
 * usual reason (it was needed here), and cost the usual price -- the bar
 * fetched extensions its own way, the rail fetched them another way, and the
 * two quietly disagreed about what an extension record contains. Notably the
 * bar dropped the `system` flag, which is why the mobile drawer could not
 * separate platform apps from the user's own.
 *
 * Now both surfaces normalise through one module, so that class of drift is
 * gone by construction rather than by vigilance.
 */
export default function GlobalNav({ userEmail, isAdmin, userRole = 'user', userId }: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  const {
    navData,
    trayContributions,
    menuContributions,
    toggleConfirmation: handleConfirmationToggle,
  } = useNavData();

  // Dismiss the user menu on any click outside it. A menu that survives the
  // click meant to close it is the bug people describe as "it followed me".
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);
  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/login';
  }

  const {
    extensions, assistantEnabled, assistantName, assistantAvatar, timezone,
    automationsCount, confirmationEnabled, canToggleConfirmation,
    agencyName, logoUrl, logoDarkUrl,
  } = navData;
  // The Panel only has a dark theme today, so logo_dark_url wins when present.
  // `logoUrl` is already sanitised server-side (https:// or /-relative path),
  // so rendering the raw value in `<img src>` is safe from XSS.
  const effectiveLogoSrc = (logoDarkUrl && logoDarkUrl.trim()) || logoUrl || '/imperal-logo.svg';
  const effectiveLogoAlt = agencyName || 'Imperal';

  // ── Why this row is nearly empty now ────────────────────────────────────
  //
  // It used to carry "AI Cloud Agents" and "Marketplace". Both are gone, and
  // neither destination is: they moved to the place that already owns them.
  //
  //   MARKETPLACE   is a tab inside Start. Keeping a top-bar link to it meant
  //                 two doors to one store, and the one in the bar could not
  //                 search, filter or install -- it only navigated away from
  //                 whatever you were doing.
  //   AI CLOUD AGENTS is the automation icon in the system tray, which shows
  //                 a live count. A text link cannot, so the bar was the
  //                 weaker copy of a control we already ship.
  //
  // The Hub is likewise NOT repeated as a text link: it is the corner block
  // two centimetres to the left of this row. The same destination twice, side
  // by side, is how a nav bar teaches people its items are decorative.
  //
  // The Cmd/Ctrl+K hint lives in the Start button's tooltip, next to the
  // button that chord opens.
  //
  // `automationsEnabled` / `marketplaceEnabled` are no longer read HERE. They
  // still exist in nav data and still do their work -- gating the tray icon
  // and the launchpad's store tab -- but at those surfaces, not in this bar.
  // Destructuring them here just to ignore them would leave two variables
  // that look load-bearing and are not.

  // Contributed menu entries, bucketed by the section each declared.
  // Memoised on the contributions themselves rather than computed inline:
  // opening and closing this menu re-renders the nav constantly, and the
  // grouping depends on nothing else.
  const menuSections = useMemo(
    () => groupMenuBySection(menuContributions),
    [menuContributions],
  );

  // The mobile drawer lists the user's OWN apps only.
  //
  // The platform's apps (admin, billing, developer, ...) are reached through
  // the launchpad, which now groups them under their own heading -- the
  // drawer's own "All apps & marketplace" button opens exactly that. Listing
  // them here as well would put both kinds in one undifferentiated column on
  // the smallest screen we ship: the place with the least room to waste on
  // duplication.
  //
  // Filtering happens HERE and not inside the drawer on purpose: the drawer
  // renders what it is handed. Teaching it what "system" means would give a
  // second component an opinion about app classification, and opinions in two
  // places drift.
  const drawerApps = useMemo(() => extensions.filter((e) => !e.system), [extensions]);

  return (
    <>
      <div className="h-12 bg-gray-900 border-b border-gray-800 flex items-center px-2 sm:px-4 flex-shrink-0 gap-1 sm:gap-2 min-w-0">
        {/* Left: Hamburger (mobile) + Logo + Nav */}
        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0 md:min-w-0 md:shrink">
          <button
            className="md:hidden w-9 h-9 flex items-center justify-center rounded-lg hover:bg-gray-800 transition-colors shrink-0"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open menu"
          >
            <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>

          {/* ── Launcher ──────────────────────────────────────────────────
              A logo used to sit here, linking to /assistant -- a destination
              the nav already offers two items to the right. It is now the
              launchpad opener, and it is drawn as a FILLED BLOCK rather than
              a floating icon, for two reasons.

              READABILITY: a bare mark with a hover background looks like
              decoration. Solid brand fill says "button" before anyone hovers.

              GEOMETRY: the block is exactly one rail wide
              (--imp-sidebar-width, the same token the rail itself uses) and
              exactly as tall as the bar, flush into the corner -- the
              negative margins cancel the bar's own px-3/px-4. So it reads as
              the head of the left column, perfectly square to the rail below
              it, and it stays that way if the rail's width is ever retuned:
              no magic number to drift.

              The mark is centred by the flexbox, so its optical centre is the
              block's centre on both axes -- symmetry by construction rather
              than by hand-tuned padding.

              The launchpad itself lives in ExtensionSidebar, next to the pin
              state it needs; this button announces intent on the window and
              the rail answers. The rail is `hidden md:flex` -- hidden by CSS
              but still mounted -- so the bridge works at every width. */}
          {assistantEnabled && (
            <HubButton
              active={pathname === '/assistant' || pathname === '/'}
              name={assistantName}
              avatar={assistantAvatar}
            />
          )}

          {/* One switcher instead of a flat link per destination. Admin is
              deliberately NOT here any more: it is a tool, not a place you
              work in, and it still lives in the user menu under the same
              permission gate it always had. */}
          {/* No overflow-hidden here. It was left over from the flat text
              links that used to live in this row and needed truncating; with
              a popover inside, that one class CLIPS the whole dropdown -- the
              menu still exists in the DOM, it is simply painted outside the
              box and never seen. */}
          <div className="hidden md:flex items-center gap-1 min-w-0">
            <WorkspaceSwitcher isAdmin={isAdmin} />
          </div>
        </div>

        <div className="flex-1" />

        <div className="flex items-center gap-1 sm:gap-2 min-w-0 shrink-0">
          <SystemTray
            timezone={timezone}
            automationsCount={automationsCount}
            onTimezoneChange={() => window.location.reload()}
            confirmationEnabled={confirmationEnabled}
            canToggleConfirmation={canToggleConfirmation}
            onConfirmationToggle={handleConfirmationToggle}
            contributions={trayContributions}
          />

          {/* MOBILE ONLY. The bell's home is the rail (see ExtensionSidebar),
              but the rail is `hidden md:block` -- so on a phone that home does
              not exist and notifications would be unreachable. Below md the
              top bar keeps it; from md up the rail owns it, and showing both
              would be two bells with one unread count. */}
          <div className="md:hidden">
            <NotificationBell userId={userId} />
          </div>

          <div className="relative hidden md:block" ref={menuRef}>
            <button onClick={() => setMenuOpen(!menuOpen)}
              className="flex items-center gap-2 px-2 py-1.5 text-gray-300 hover:text-body hover:bg-gray-800 rounded-lg text-sm transition-colors">
              <span className="w-6 h-6 rounded-full bg-blue-600 flex items-center justify-center text-xs font-bold text-white">
                {userEmail.charAt(0).toUpperCase()}
              </span>
              <span className="hidden lg:inline text-xs max-w-[12ch] truncate">{userEmail}</span>
            </button>

            {menuOpen && (
              <div className="absolute right-0 top-full mt-1 bg-gray-900 border border-gray-700 rounded-xl shadow-2xl w-48 z-50 py-1">
                <div className="px-4 py-2 border-b border-gray-800">
                  <p className="text-xs text-body font-medium truncate">{userEmail}</p>
                  <p className="text-xs text-gray-500">{userRole.charAt(0).toUpperCase() + userRole.slice(1)}</p>
                </div>
                <div className="px-4 py-2 flex items-center justify-between border-b border-gray-800">
                  <span className="text-xs text-gray-400">Theme</span>
                  <ThemeToggle />
                </div>
                {/* ── section: main ───────────────────────────────────────
                    Platform entries first (they sit below the SDK's
                    documented order floor of 100), then whatever extensions
                    contributed. An extension that specifies no order lands
                    after the furniture without having to know it exists. */}
                {/* Also here, not only in the desktop row: that row is
                    md:flex, so on a phone this menu is the ONLY way in. */}
                {/* The same registry as the desktop switcher, rendered flat:
                    a popover inside a popover has nowhere to go on a phone.
                    One authoritative source, two shapes -- adding a workspace must
                    never mean remembering to edit the mobile menu too. */}
                <WorkspaceSwitcher isAdmin={isAdmin} inline onNavigate={() => setMenuOpen(false)} />
                <div className="border-t border-gray-800 my-1" />
                <Link href="/settings" className={`block px-4 py-2 text-xs transition-colors ${pathname === "/settings" ? "bg-gray-800 text-blue-400" : "text-gray-300 hover:bg-gray-800 hover:text-body"}`} onClick={() => setMenuOpen(false)}>Settings</Link>
                <Link href="/connections" className={`block px-4 py-2 text-xs transition-colors ${pathname.startsWith("/connections") ? "bg-gray-800 text-blue-400" : "text-gray-300 hover:bg-gray-800 hover:text-body"}`} onClick={() => setMenuOpen(false)}>Connections</Link>
                <UserMenuContributions items={menuSections.main} onDone={() => setMenuOpen(false)} />

                {/* ── section: admin ──────────────────────────────────────
                    Gated on isAdmin as a whole, which is why the SDK lets an
                    extension declare section="admin" without shipping its own
                    permission check: contributing here inherits the host's
                    gate rather than re-implementing it. */}
                {isAdmin && (
                  <>
                    <Link href="/ext/admin" className={`block px-4 py-2 text-xs transition-colors ${pathname.startsWith("/ext/admin") ? "bg-gray-800 text-blue-400" : "text-gray-300 hover:bg-gray-800 hover:text-body"}`} onClick={() => setMenuOpen(false)}>Admin Panel</Link>
                    <UserMenuContributions items={menuSections.admin} onDone={() => setMenuOpen(false)} />
                  </>
                )}

                {/* ── section: footer ─────────────────────────────────────
                    Reserved: sign-out is the platform's, and an extension
                    cannot contribute next to it. The divider used to live
                    inside the isAdmin branch, so a non-admin got a Sign out
                    button welded to the item above it; now it belongs to the
                    footer and every user gets the same separation. */}
                <div className="border-t border-gray-800 my-1" />
                <button onClick={handleLogout} className="w-full text-left px-4 py-2 text-xs text-gray-400 hover:bg-gray-800 hover:text-red-400">
                  Sign out
                </button>
              </div>
            )}
          </div>

        </div>
      </div>

      <MobileDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        extensions={drawerApps}
        assistantEnabled={assistantEnabled}
        isAdmin={isAdmin}
        userEmail={userEmail}
        onLogout={handleLogout}
        logoSrc={effectiveLogoSrc}
        agencyName={effectiveLogoAlt}
      />
    </>
  );
}
