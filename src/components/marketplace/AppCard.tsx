'use client';
import AppIcon from '@/components/AppIcon';

import { useState, useCallback, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import type { MarketplaceApp } from '@/lib/marketplace';
import { pricingPill, tokHint, installLabel } from '@/lib/marketplace-pricing';

export function formatNumber(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K';
  return n.toLocaleString();
}

// The 2-axis pricing rules moved to @/lib/marketplace-pricing so the launchpad
// quotes prices from the same source as this storefront card. Two copies of a
// pricing rule is one copy too many.

// Shared marketplace app card, used by both the marketplace listing and the
// developer profile so the two stay pixel-identical (one authoritative source).
export default function AppCard({ app }: { app: MarketplaceApp }) {
  const router = useRouter();
  const [installed, setInstalled] = useState(app.is_installed ?? false);
  const [busy, setBusy] = useState(false);

  useEffect(() => { setInstalled(app.is_installed ?? false); }, [app.is_installed]);

  const toggleInstall = useCallback(async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    const willInstall = !installed;
    setBusy(true);
    setInstalled(willInstall); // optimistic
    try {
      const res = await fetch(`/api/marketplace/apps/${app.app_id}/install`, {
        method: willInstall ? 'POST' : 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        setInstalled(d.installed ?? willInstall);
        if (typeof window !== 'undefined') window.dispatchEvent(new Event('imperal:extensions-changed'));
      } else if (res.status === 401) {
        router.push(`/marketplace/${app.app_id}`);
        setInstalled(!willInstall);
      } else {
        setInstalled(!willInstall);
      }
    } catch {
      setInstalled(!willInstall);
    } finally {
      setBusy(false);
    }
  }, [app.app_id, busy, installed, router]);

  // Button copy comes from the shared pricing module: the launchpad renders
  // the same label for the same app, and the "no monthly price published ->
  // say Get, never invent a number" rule lives in exactly one place.
  const label = installLabel(installed, app.pricing_model, app.pricing_config);

  const pill = pricingPill(app.pricing_model, app.price_range);
  const hint = tokHint(app.pricing_model, app.price_range);
  const devHref = `/marketplace/developer/${app.developer_nickname || app.developer_id}`;
  const detailHref = `/marketplace/${app.app_id}`;

  return (
    <div className="flex h-full flex-col rounded-2xl border border-gray-800 bg-gray-900 p-5 transition-colors hover:border-gray-700">
      {/* header: icon · identity · install */}
      <div className="flex items-start gap-3.5">
        <div className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl border border-blue-500/30 bg-blue-500/15">
          <AppIcon appId={app.app_id} displayName={app.display_name} className="w-7 h-7 rounded-lg" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <Link href={detailHref} className="truncate text-[15px] font-semibold text-gray-100 transition-colors hover:text-body">
              {app.display_name}
            </Link>
            {app.featured && (
              <span className="shrink-0 rounded border border-yellow-500/40 bg-yellow-500/10 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-yellow-400">FEATURED</span>
            )}
          </div>
          <div className="mt-1 flex min-w-0 items-center gap-1.5 text-[12px] text-gray-500">
            {app.review_count > 0 ? (
              <span className="shrink-0 text-yellow-400">★ {app.avg_rating.toFixed(1)} <span className="text-gray-500">({app.review_count})</span></span>
            ) : (
              <span className="shrink-0 text-gray-600">No ratings</span>
            )}
            <span className="opacity-40">·</span>
            <Link href={devHref} onClick={(e) => e.stopPropagation()} className="truncate transition-colors hover:text-blue-400">
              by {app.developer_nickname || app.developer_name}
            </Link>
          </div>
        </div>
        <button
          type="button"
          onClick={toggleInstall}
          disabled={busy}
          className={`shrink-0 cursor-pointer rounded-lg px-4 py-2 text-[13px] font-semibold whitespace-nowrap transition-colors disabled:opacity-60 ${
            installed
              ? 'border border-gray-700 bg-gray-800 text-gray-300 hover:border-red-900/50 hover:bg-red-900/20 hover:text-red-400'
              : 'bg-blue-600 text-white hover:bg-blue-500'
          }`}
        >
          {busy ? '…' : label}
        </button>
      </div>

      {/* pricing */}
      <div className="mt-3.5 flex flex-wrap items-center gap-2">
        <span className={`rounded-md px-2.5 py-1 text-[11.5px] font-semibold ${pill.free ? 'bg-green-500/10 text-green-400' : 'bg-blue-500/10 text-blue-400'}`}>
          {pill.label}
        </span>
        {hint && <span className="text-[11.5px] text-gray-500">{hint}</span>}
      </div>

      {/* description (clamped → uniform height; flex-1 pins the footer) */}
      <p className="mt-3 line-clamp-2 min-h-[2.7em] flex-1 text-[13px] leading-[1.55] text-gray-400">
        {app.short_description || ' '}
      </p>

      {/* footer: stats · explore (aligned across all cards) */}
      <div className="mt-3.5 flex items-center justify-between gap-3 border-t border-gray-800 pt-3.5">
        <span className="truncate text-[12px] text-gray-500">
          {(app.tool_count ?? 0) > 0 && <>{app.tool_count} capabilities <span className="opacity-40">·</span> </>}
          {formatNumber(app.total_actions)} actions <span className="opacity-40">·</span> {formatNumber(app.install_count)} installs
        </span>
        <Link href={detailHref} className="inline-flex shrink-0 items-center gap-1 text-[12.5px] font-semibold text-blue-400 transition-colors hover:text-blue-300">
          Explore <span aria-hidden>→</span>
        </Link>
      </div>
    </div>
  );
}
