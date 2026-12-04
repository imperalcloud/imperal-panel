import { getSession } from '@/lib/session';
import GlobalNav from '../(app)/components/GlobalNav';
import ExtensionSidebar from '../(app)/components/ExtensionSidebar';
import Link from 'next/link';
import { ImperalMark } from '@/components/brand/ImperalMark';

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();

  // Logged-in: GlobalNav + the SAME ExtensionSidebar as the rest of the panel,
  // so Marketplace is consistent with every other in-panel page. NO chat rail
  // here: Marketplace doesn't need the assistant chat.
  if (session) {
    const userId = session.imperal_id || session.user_id;
    return (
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
        </div>
      </div>
    );
  }

  // Anonymous: minimal header (public Marketplace browsing, no session, no sidebar).
  return (
    <div className="flex flex-col h-[100dvh] overflow-hidden">
      <div className="h-12 bg-panel border-b border-hair flex items-center px-4 shrink-0">
        <Link href="/marketplace" className="flex items-center gap-2">
          <ImperalMark className="h-7 w-7" />
          <span className="text-sm font-semibold text-body">Imperal Cloud</span>
        </Link>
        <div className="flex-1" />
        <Link
          href="/login"
          className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-sm font-medium text-white transition-colors"
        >
          Sign in
        </Link>
      </div>
      <main className="flex-1 min-h-0 overflow-hidden">
        {children}
      </main>
    </div>
  );
}
