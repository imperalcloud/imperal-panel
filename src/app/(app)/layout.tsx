import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { getSession } from '@/lib/session';
import RouteProgress from '@/components/nav/RouteProgress';
import ExtensionSidebar from './components/ExtensionSidebar';
import GlobalNav from './components/GlobalNav';
import { EventRefresher } from './components/EventRefresher';
import { EventFilter } from './components/EventFilter';
import ChatProvider from '@/components/chat/ChatProvider';
import ChatRailAside from '@/components/chat/ChatRailAside';
import { WorkspaceFocusWarmer } from '@/components/WorkspaceFocusWarmer';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect('/login');

  const userId = session.imperal_id || session.user_id;

  return (
    <ChatProvider userId={userId} userEmail={session.email} userRole={session.role}>
      {/* Instant click feedback for EVERY navigation in the app shell.
          Suspense because it reads searchParams; it renders nothing until a
          click actually starts a navigation, so it costs nothing visually. */}
      <Suspense fallback={null}>
        <RouteProgress />
      </Suspense>
      <div className="flex flex-col h-[100dvh] overflow-hidden">
        <GlobalNav
          userEmail={session.email}
          isAdmin={session.role === 'admin'}
          userRole={session.role}
          userId={userId}
        />
        <div className="flex flex-1 min-h-0 overflow-hidden">
          <ExtensionSidebar userId={userId} />
          <main className="flex-1 min-w-0 overflow-hidden">{children}</main>
          <ChatRailAside />
        </div>
        <EventFilter userId={userId} />
        <EventRefresher />
        <WorkspaceFocusWarmer />
      </div>
    </ChatProvider>
  );
}
