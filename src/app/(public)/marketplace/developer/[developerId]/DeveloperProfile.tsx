'use client';

import Link from 'next/link';
import AppCard, { formatNumber } from '@/components/marketplace/AppCard';
import type { DeveloperProfile as DevProfile } from '@/lib/marketplace';

// Brand-safe tier badges (no purple, brand palette has none).
const TIER_STYLE: Record<string, string> = {
  explorer: 'text-gray-300 bg-gray-800 border-gray-700',
  indie: 'text-blue-400 bg-blue-500/10 border-blue-500/30',
  studio: 'text-blue-400 bg-blue-500/10 border-blue-500/30',
  partner: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/30',
};

export default function DeveloperProfile({ developer }: { developer: DevProfile }) {
  const tierStyle = TIER_STYLE[developer.tier] || TIER_STYLE.explorer;
  const initial = developer.name?.charAt(0).toUpperCase() || '?';

  return (
    <div className="h-full flex flex-col overflow-hidden bg-app">
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-[1200px] mx-auto px-7 pb-12">
          {/* back */}
          <Link href="/marketplace" className="inline-flex items-center gap-1.5 text-[14px] text-gray-400 hover:text-gray-100 mt-[26px] transition-colors">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
              <path d="M15 18l-6-6 6-6" />
            </svg>
            Back to Marketplace
          </Link>

          {/* header */}
          <div className="flex items-center gap-5 mt-6">
            <div className="grid place-items-center w-20 h-20 rounded-2xl bg-blue-600 text-white text-[32px] font-bold shrink-0">
              {initial}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-3 flex-wrap">
                <h1 className="text-[30px] font-bold tracking-[-0.5px] text-gray-100">{developer.name}</h1>
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border capitalize ${tierStyle}`}>
                  {developer.tier}
                </span>
              </div>
              {developer.joined && (
                <p className="text-gray-500 text-[13px] mt-1.5">
                  Joined {new Date(developer.joined).toLocaleDateString()}
                </p>
              )}
            </div>
          </div>

          {/* stats, identical to the marketplace listing */}
          <div className="grid grid-cols-3 gap-4 mt-[30px]">
            <div className="bg-gray-900 border border-gray-800 rounded-[14px] px-6 py-[22px]">
              <div className="text-[30px] font-bold tracking-[-0.5px] text-gray-100 leading-none">{developer.apps_count}</div>
              <div className="text-gray-600 text-[11px] tracking-[1px] uppercase mt-1">Extensions</div>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-[14px] px-6 py-[22px]">
              <div className="text-[30px] font-bold tracking-[-0.5px] text-gray-100 leading-none">{formatNumber(developer.total_actions)}</div>
              <div className="text-gray-600 text-[11px] tracking-[1px] uppercase mt-1">Total Actions</div>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-[14px] px-6 py-[22px]">
              <div className="text-[30px] font-bold tracking-[-0.5px] text-gray-100 leading-none">{formatNumber(developer.total_installs)}</div>
              <div className="text-gray-600 text-[11px] tracking-[1px] uppercase mt-1">Total Installs</div>
            </div>
          </div>

          {/* apps, same shared card + grid as the marketplace */}
          <h2 className="text-gray-600 text-[12px] tracking-[1.4px] uppercase font-semibold mt-[38px] mb-4">
            Extensions by {developer.name}
          </h2>
          {developer.apps.length > 0 ? (
            <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(360px,1fr))]">
              {developer.apps.map((app) => (
                <AppCard key={app.app_id} app={app} />
              ))}
            </div>
          ) : (
            <p className="text-gray-500 text-sm">No public extensions yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}
