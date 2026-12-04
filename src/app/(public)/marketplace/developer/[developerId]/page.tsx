import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { fetchDeveloper } from '@/lib/marketplace';
import { getSession } from '@/lib/session';
import { getImperalId } from '@/lib/resolve-user';
import DeveloperProfile from './DeveloperProfile';

type Props = { params: Promise<{ developerId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { developerId } = await params;
  const dev = await fetchDeveloper(developerId);
  if (!dev) return { title: 'Developer Not Found | Imperal Marketplace' };
  return {
    title: `${dev.name} | Imperal Marketplace Developer`,
    description: `${dev.name} has ${dev.apps_count} extensions with ${dev.total_actions.toLocaleString()} total actions on Imperal Cloud`,
    openGraph: {
      title: `${dev.name} | Imperal Developer`,
      description: `${dev.apps_count} extensions, ${dev.total_actions.toLocaleString()} actions`,
      type: 'profile',
    },
  };
}

export default async function DeveloperPage({ params }: Props) {
  const { developerId } = await params;
  // Resolve the acting user so each app card shows the correct Install/Uninstall
  // state (gateway populates is_installed), exactly like the main marketplace.
  const session = await getSession();
  const userId = session ? (await getImperalId(session)) ?? undefined : undefined;
  const dev = await fetchDeveloper(developerId, userId);
  if (!dev) notFound();
  return <DeveloperProfile developer={dev} />;
}
