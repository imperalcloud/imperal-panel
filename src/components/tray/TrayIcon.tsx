'use client';

import type { ComponentType, ReactElement } from 'react';
import { icons } from 'lucide-react';
import CreditsIcon from '@/components/CreditsIcon';

/**
 * Resolve a tray item's icon NAME to something renderable.
 *
 * WHY A REGISTRY AND NOT JUST LUCIDE. The tray takes an icon name off a
 * manifest, so the host has to turn a string into a glyph. Doing that against
 * lucide alone means the platform's own marks are unreachable by name: the
 * credit counter is drawn with `CreditsIcon`, a house glyph that exists in no
 * icon set, and when billing moved out to `@ext.tray` the only thing it could
 * ask for was a lucide look-alike ("Coins"). The number stayed correct and the
 * mark silently changed under the user — which is exactly what a contract is
 * supposed to prevent.
 *
 * So: a small, explicit registry of the platform's OWN marks, keyed by
 * lowercase semantic names, checked before lucide. An extension asks for what
 * the thing IS ("credits"), not for a drawing, and the design system decides
 * what that looks like — the same division of labour the badge colours already
 * use ('red' -> `bg-danger`, never a raw hex).
 *
 * PRECEDENCE is deliberate: platform marks win over an identically-named
 * lucide icon, because these names are ours to define. Everything else falls
 * through to lucide, so the whole icon set stays available to extensions with
 * zero registration, and an unknown name degrades to a neutral circle rather
 * than an empty hole in the strip.
 */

export interface TrayIconProps {
  size?: number;
  className?: string;
}

/** The platform's own marks, addressable by name from any manifest. */
const PLATFORM_ICONS: Record<string, ComponentType<TrayIconProps>> = {
  credits: ({ size = 14, className }: TrayIconProps) => (
    // CreditsIcon sizes through className (it has no `size` prop), so the
    // numeric size is translated into an inline box. Passing `w-3 h-3` instead
    // would pin it to 12px and ignore the caller's size entirely.
    <span
      className={className}
      style={{ display: 'inline-flex', width: size, height: size }}
      aria-hidden
    >
      <CreditsIcon className="w-full h-full" />
    </span>
  ),
};

/**
 * Returns a COMPONENT, so callers render it as `<Icon size={14} />` exactly
 * like a lucide icon. Note the capitalised binding at every use site: a
 * lowercase JSX tag is read by React as an HTML element name, not a component.
 */
export function resolveTrayIcon(name: string): ComponentType<TrayIconProps> {
  const platform = PLATFORM_ICONS[(name || '').toLowerCase()];
  if (platform) return platform;
  return (icons[name as keyof typeof icons] ??
    icons.Circle) as unknown as ComponentType<TrayIconProps>;
}

/** Convenience wrapper: `<TrayIcon name="credits" />`. */
export function TrayIcon({
  name,
  size = 14,
  className,
}: TrayIconProps & { name: string }): ReactElement {
  const Resolved = resolveTrayIcon(name);
  return <Resolved size={size} className={className} />;
}
