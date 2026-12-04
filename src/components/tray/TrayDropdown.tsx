import { DeclarativeRenderer } from '@/components/declarative';
import type { UINode, UIAction } from '@/components/declarative/types';
import type { AnchoredStyle } from '@/lib/shell/use-anchored-panel';

interface Props {
  appId: string;
  node: UINode;
  /** Coordinates measured against the viewport by `useAnchoredPanel`. */
  style: AnchoredStyle;
  onAction?: (action: UIAction) => void;
}

/**
 * The panel behind a tray icon.
 *
 * It used to be `absolute right-0 top-full w-80 max-h-96`, which is correct
 * for exactly one situation: an icon near the top-right corner of a wide
 * window. That is where the tray happens to live today, so the bug never
 * showed -- but it is the same latent failure the notification bell hit the
 * moment its trigger moved, and a tray on a narrow phone (or an item early in
 * the strip) reproduces it immediately: `right-0` pins the panel's right edge
 * to the ICON, so a 320px panel hanging off an icon 60px from the left runs
 * off the screen.
 *
 * Position, width and height now come from the same hook the rest of the
 * shell uses, so this cannot drift out of the viewport at any size.
 */
export function TrayDropdown({ appId, node, style, onAction }: Props) {
  return (
    <div
      data-tray-dropdown={appId}
      style={style}
      className="z-50 bg-surface-1 border border-hair shadow-2xl shadow-black/40 rounded-lg overflow-y-auto overscroll-contain"
    >
      <DeclarativeRenderer node={node} onAction={onAction} />
    </div>
  );
}
