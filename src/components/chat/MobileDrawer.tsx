'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import AppIcon from "@/components/AppIcon";
import { usePathname } from 'next/navigation';
import { ThemeToggle } from '@/components/shell/ThemeToggle';
import { BrandLogo } from '@/components/brand/ImperalMark';
import { LayoutGrid } from 'lucide-react';

interface Extension {
  extension_id: string;
  display_name: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  extensions: Extension[];
  assistantEnabled: boolean;
  isAdmin: boolean;
  userEmail: string;
  onLogout: () => void;
  logoSrc?: string;
  agencyName?: string;
}

export default function MobileDrawer({ open, onClose, extensions, assistantEnabled, isAdmin, userEmail, onLogout, logoSrc, agencyName }: Props) {
  const pathname = usePathname();
  const drawerRef = useRef<HTMLDivElement>(null);
  const [closing, setClosing] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);

  // Close on navigation
  useEffect(() => {
    onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const handleClose = () => {
    setClosing(true);
    setTimeout(() => {
      setClosing(false);
      onClose();
    }, 150);
  };

  if (!open && !closing) return null;

  const navLinks: { href: string; label: string; icon: string }[] = [];
  if (assistantEnabled) navLinks.push({ href: '/assistant', label: 'Assistant', icon: '💬' });
  navLinks.push({ href: '/ext/automations', label: 'AI Cloud Agents', icon: '⚡' });
  navLinks.push({ href: '/marketplace', label: 'Marketplace', icon: '+' });
  navLinks.push({ href: '/settings', label: 'Settings', icon: '⚙' });
  if (isAdmin) navLinks.push({ href: '/ext/admin', label: 'Admin', icon: '🛡' });

  const logo = (!logoFailed && logoSrc) ? logoSrc : '/imperal-logo.svg';

  return (
    <div className="fixed inset-0 z-50 md:hidden">
      {/* Overlay */}
      <div
        className="absolute inset-0 bg-black/50"
        style={{ animation: closing ? 'none' : 'overlay-fade-in 200ms ease-out' }}
        onClick={handleClose}
      />

      {/* Drawer */}
      <div
        ref={drawerRef}
        className="absolute top-0 left-0 bottom-0 w-[85vw] sm:w-64 bg-app border-r border-gray-800 flex flex-col"
        style={{ animation: closing ? 'drawer-slide-out 150ms ease-in forwards' : 'drawer-slide-in 200ms ease-out' }}
      >
        {/* Header, brand logo (per-agency) lives here on mobile */}
        <div className="h-12 flex items-center px-4 border-b border-gray-800 shrink-0">
          <BrandLogo src={logo} alt={agencyName || 'Imperal'} className="h-7 w-7 mr-2" />
          <span className="text-body font-semibold text-sm truncate">Imperal Cloud</span>
        </div>

        {/* Nav links */}
        <div className="py-2 border-b border-gray-800">
          {navLinks.map(link => (
            <Link
              key={link.href}
              href={link.href}
              className={`flex items-center gap-3 px-4 py-2.5 text-sm transition-colors ${
                pathname.startsWith(link.href)
                  ? 'bg-gray-800 text-body'
                  : 'text-gray-400 hover:text-body hover:bg-gray-800/50'
              }`}
            >
              <span className="w-5 text-center">{link.icon}</span>
              {link.label}
            </Link>
          ))}
        </div>

        {/* Apps
            ────────────────────────────────────────────────────────────────
            The user's OWN apps only. The platform's apps live in the Start
            menu at the foot of the rail; listing them again here put both
            kinds in one undifferentiated column on the smallest screen we
            ship. GlobalNav does the filtering -- this drawer renders what it
            is handed and holds no opinion about what "system" means. */}
        <div className="flex-1 overflow-y-auto py-2">
          <div className="px-4 py-1 text-[10px] uppercase tracking-widest text-gray-600 font-semibold">
            My apps
          </div>

          {/* THE ONLY WAY INTO THE LAUNCHPAD ON A PHONE.
              The launcher button in the top bar is `hidden md:flex`, and the
              Cmd/Ctrl+K chord needs a keyboard -- so on mobile the launchpad
              was unreachable, and with it the pin badges. Pinning an app from
              a phone was therefore impossible, which is exactly what was
              reported.

              It dispatches the same window event the desktop button does. The
              rail that answers is `hidden md:flex` -- hidden by CSS but still
              MOUNTED -- so the bridge works at every width, including here
              where no rail is on screen at all. */}
          <button
            type="button"
            onClick={() => {
              window.dispatchEvent(new Event('imperal:launchpad-toggle'));
              handleClose();
            }}
            className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-muted hover:text-body hover:bg-raised/50 transition-colors"
          >
            <span className="shrink-0 w-5 grid place-items-center">
              <LayoutGrid className="w-4 h-4" />
            </span>
            All apps &amp; marketplace
          </button>

          {extensions.map(ext => {
            const isActive = pathname === `/ext/${ext.extension_id}`;
            return (
              <Link
                key={ext.extension_id}
                href={`/ext/${ext.extension_id}`}
                className={`flex items-center gap-3 px-4 py-2.5 text-sm transition-colors ${
                  isActive
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted hover:text-body hover:bg-raised/50'
                }`}
              >
                <span className="shrink-0">
                  <AppIcon appId={ext.extension_id} displayName={ext.display_name} className="w-5 h-5" />
                </span>
                {ext.display_name}
              </Link>
            );
          })}
        </div>

        {/* User info + theme + logout at bottom */}
        <div className="mt-auto border-t border-gray-800 p-4">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center text-xs font-bold text-white">
              {userEmail.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-xs text-body truncate">{userEmail}</p>
              <p className="text-[10px] text-gray-500">{isAdmin ? 'Administrator' : 'User'}</p>
            </div>
          </div>
          <div className="flex items-center justify-between px-3 py-2 mb-1">
            <span className="text-xs text-gray-400">Theme</span>
            <ThemeToggle />
          </div>
          <button
            onClick={() => { onLogout(); handleClose(); }}
            className="w-full text-left px-3 py-2 rounded-lg text-xs text-gray-400 hover:bg-gray-800 hover:text-red-400 transition-colors"
          >
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}
