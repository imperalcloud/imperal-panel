'use client';

import { useSession } from '@/lib/use-session';
import ActivityClient from './ActivityClient';

export default function ActivityPage() {
  const session = useSession();
  if (!session) return null;

  const isAdmin = (session as any).role === 'admin';

  return (
    <div className="h-full flex flex-col p-6 overflow-hidden">
      <ActivityClient isAdmin={isAdmin} />
    </div>
  );
}
