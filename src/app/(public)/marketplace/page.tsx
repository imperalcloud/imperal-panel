import type { Metadata } from 'next';
import { fetchFeatured, fetchCategories, fetchApps, fetchMarketplaceStats } from '@/lib/marketplace';
import { getSession } from '@/lib/session';
import { getImperalId } from '@/lib/resolve-user';
import MarketplaceBrowse from './MarketplaceBrowse';

export const metadata: Metadata = {
  title: 'Marketplace | Imperal Cloud',
  description: 'Discover and install AI-powered extensions for Imperal Cloud. Browse tools, productivity apps, marketing automation, and more.',
  openGraph: {
    title: 'Imperal Cloud Marketplace',
    description: 'Discover AI-powered extensions for your cloud workflow',
    type: 'website',
  },
};

export default async function MarketplacePage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | undefined }>;
}) {
  const sp = await searchParams;
  // Resolve the acting user so the SSR first paint already shows correct
  // Installed/Uninstall state on every card (gateway populates is_installed).
  const session = await getSession();
  const userId = session ? (await getImperalId(session)) ?? undefined : undefined;
  const [featuredRaw, categories, listingRaw, stats] = await Promise.all([
    fetchFeatured(6),
    fetchCategories(),
    fetchApps({
      search: sp.search || '',
      category: sp.category || '',
      sort: sp.sort || 'actions',
      page: parseInt(sp.page || '1'),
      userId,
    }),
    fetchMarketplaceStats(),
  ]);

  const featured = featuredRaw;
  const listing = {
    ...listingRaw,
    apps: listingRaw.apps,
  };

  return (
    <MarketplaceBrowse
      featured={featured}
      categories={categories}
      initialListing={listing}
      stats={stats}
      initialSearch={sp.search || ''}
      initialCategory={sp.category || ''}
      initialSort={sp.sort || 'actions'}
    />
  );
}
