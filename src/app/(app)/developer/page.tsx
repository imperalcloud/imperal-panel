'use client';

import { useSession } from '@/lib/use-session';
import DeveloperClient from './DeveloperClient';

export default function DeveloperPage() {
  const session = useSession();
  if (!session) return null;

  // ABAC: DeveloperClient fetches /api/me/extensions which is filtered
  // by access policy. Each user sees only extensions they have access to.
  // Owner tracking (showing only owned extensions) is planned for next phase.
  return (
    <div className="h-full flex flex-col p-6 overflow-hidden">
      <DeveloperClient userRole={session.role} />
    </div>
  );
}
