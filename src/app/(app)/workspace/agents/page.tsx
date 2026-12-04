'use client';

import { useSession } from '@/lib/use-session';
import AgentsRoom from './AgentsRoom';
import WorkspaceLoading from '../loading';

// Thin route gate identical to Ops and Conversations:
// renders the room placeholder while session hydrates from client storage.
export default function AgentsPage() {
  const session = useSession();
  if (!session) return <WorkspaceLoading />;

  return (
    <div className="h-full overflow-hidden p-4 md:p-6">
      <AgentsRoom />
    </div>
  );
}
