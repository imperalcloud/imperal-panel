'use client';

import { useSession } from '@/lib/use-session';
import OpsRoom from './OpsRoom';
import WorkspaceLoading from '../loading';

// Thin by design, exactly like the Conversations route: the route owns the shell
// padding and the session gate, the client component owns the room.
//
// The gate renders the room placeholder, never null -- useSession seeds from
// localStorage, which does not exist during the server render, so the first
// render is always session-less and `return null` would make it a blank page.

export default function OpsPage() {
  const session = useSession();
  if (!session) return <WorkspaceLoading />;

  return (
    <div className="h-full overflow-hidden p-6">
      <OpsRoom />
    </div>
  );
}
