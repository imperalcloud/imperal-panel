'use client';

import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { icons } from 'lucide-react';
import { Loader2 } from 'lucide-react';
import type { MenuContribution } from '@/lib/ui-contributions';

interface Props {
  items: MenuContribution[];
  /** Close the menu after a click resolves. */
  onDone: () => void;
}

/**
 * The extension-contributed slice of the top-right user menu.
 *
 * Before SDK 5.10.0 this menu was four hardcoded links and there was no way
 * in: an extension could not add "Billing portal" or "Disconnect account"
 * where a user would actually look for it. `@ext.menu_item` fills that gap,
 * and this component renders the result.
 *
 * TWO SHAPES, one contract (mirrors MenuItemDef in the SDK):
 *
 *   path set  — a plain navigation link. We route with the client router
 *               rather than a full page load, so the shell is not rebuilt
 *               just to move between two Panel routes.
 *   no path   — dispatch `__menu__{itemId}` through the SAME endpoint the
 *               extension's own page uses (/api/extensions/{appId}/call).
 *               Reusing it is deliberate: a menu entry must behave exactly
 *               like the same action triggered from the extension's panel,
 *               including how its result is interpreted.
 *
 * The result is interpreted the way `handleAction` in ExtensionPage does for
 * the two outcomes a menu entry can sensibly produce — navigate somewhere, or
 * open a URL. Anything else is treated as "done, close the menu": a menu is
 * not a place to render a panel tree.
 */
export default function UserMenuContributions({ items, onDone }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  const run = useCallback(
    async (item: MenuContribution) => {
      // Navigation items never call the handler — the SDK documents this
      // explicitly, so a path-only item costs zero round trips.
      if (item.path) {
        router.push(item.path);
        onDone();
        return;
      }

      // Guard against a double-click firing the handler twice: a menu entry
      // may well be destructive (the contract has a `danger` flag for exactly
      // that), and "disconnect account" running twice is not a no-op.
      if (busy) return;
      setBusy(item.key);

      try {
        const res = await fetch(`/api/extensions/${encodeURIComponent(item.appId)}/call`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            function: `__menu__${item.itemId}`,
            params: {},
          }),
        });

        const data = res.ok ? await res.json().catch(() => null) : null;
        const action = (data?.action ?? data?.result?.action) as
          | Record<string, unknown>
          | undefined;

        if (action?.action === 'navigate' && typeof action.path === 'string') {
          router.push(action.path);
        } else if (action?.action === 'open' && typeof action.url === 'string') {
          window.open(action.url, '_blank', 'noopener,noreferrer');
        }
      } catch {
        // A failed menu action must not strand the menu open with a spinner.
        // The extension surfaces its own errors through the notification
        // channel; the shell's job here is to stay usable.
      } finally {
        setBusy(null);
        onDone();
      }
    },
    [busy, onDone, router],
  );

  if (items.length === 0) return null;

  return (
    <>
      {items.map((item) => {
        const Icon = item.icon
          ? icons[item.icon as keyof typeof icons] ?? null
          : null;
        const isBusy = busy === item.key;

        return (
          <button
            key={item.key}
            type="button"
            disabled={isBusy}
            onClick={() => run(item)}
            title={item.label}
            className={`w-full text-left px-4 py-2 text-xs transition-colors flex items-center gap-2 disabled:opacity-60 ${
              item.danger
                ? 'text-muted hover:bg-surface-2 hover:text-danger'
                : 'text-muted hover:bg-surface-2 hover:text-body'
            }`}
          >
            {isBusy ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : Icon ? (
              <Icon size={14} className="shrink-0" />
            ) : (
              <span className="w-3.5 shrink-0" aria-hidden />
            )}
            <span className="truncate">{item.label}</span>
          </button>
        );
      })}
    </>
  );
}
