'use client';

import { useSession } from '@/lib/use-session';
import ConversationsRoom from './ConversationsRoom';
import WorkspaceLoading from '@/app/(app)/workspace/loading';

export default function ConversationsPage() {
  const session = useSession();
  if (!session) return <WorkspaceLoading />;

  return (
    <div className="h-full overflow-hidden p-4 md:p-6">
      <ConversationsRoom />
    </div>
  );
}
