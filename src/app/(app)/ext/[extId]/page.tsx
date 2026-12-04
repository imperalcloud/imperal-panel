import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { getImperalId } from '@/lib/resolve-user';
import ExtensionPage from './ExtensionPage';
import { getExtConfigUI } from '@/lib/ext-config';

export default async function ExtPage({ params }: { params: Promise<{ extId: string }> }) {
  const { extId } = await params;
  const session = await getSession();
  if (!session) redirect('/login');

  if (extId === 'marketplace') {
    redirect('/marketplace');
  }

  // SSR Guard: admin extension is strictly restricted to admin role
  if (extId === 'admin' && (session as any).role !== 'admin') {
    redirect('/');
  }

  const userId = (await getImperalId(session)) || session.uid;
  // SSR the panel layout so the shell structure arrives WITH this
  // navigation request (one request) instead of a separate client
  // round-trip -> switching apps renders the layout immediately.
  const initialConfigUI = await getExtConfigUI(extId);

  return (
    <ExtensionPage
      key={extId}
      extId={extId}
      userId={userId}
      userEmail={session.email}
      userRole={(session as any).role}
      initialConfigUI={initialConfigUI}
      assistantName={(session as any).attributes?.assistant_name}
      timezone={(session as any).attributes?.timezone || 'UTC'}
    />
  );
}
