import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { fetchApp, fetchReviews } from '@/lib/marketplace';
import { getSession } from '@/lib/session';
import AppDetail from './AppDetail';

type Props = { params: Promise<{ appId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { appId } = await params;
  const app = await fetchApp(appId);
  if (!app) return { title: 'Not Found | Imperal Marketplace' };

  const title = `${app.display_name} | Imperal Marketplace`;
  const description = app.short_description || app.description || `${app.display_name} extension for Imperal Cloud`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'website',
      url: `https://panel.imperal.io/marketplace/${appId}`,
      siteName: 'Imperal Cloud',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
    other: {
      'application-name': app.display_name,
    },
  };
}

export default async function AppPage({ params }: Props) {
  const { appId } = await params;
  const session = await getSession();
  const [app, reviewsData] = await Promise.all([
    fetchApp(appId, session?.imperal_id),
    fetchReviews(appId, 'helpful', 1, session?.imperal_id),
  ]);

  if (!app) notFound();

  // JSON-LD structured data for SEO
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: app.display_name,
    description: app.short_description || app.description,
    applicationCategory: app.category,
    operatingSystem: 'Cloud',
    offers: {
      '@type': 'Offer',
      price: app.pricing_model === 'free' ? '0' : undefined,
      priceCurrency: 'USD',
    },
    aggregateRating: app.review_count > 0 ? {
      '@type': 'AggregateRating',
      ratingValue: app.avg_rating,
      reviewCount: app.review_count,
      bestRating: 5,
      worstRating: 1,
    } : undefined,
    author: {
      '@type': 'Person',
      name: app.developer_name,
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <AppDetail
        app={app}
        initialReviews={reviewsData}
        userId={session?.imperal_id}
        userEmail={session?.email}
      />
    </>
  );
}
