'use client';

import { useContext, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ChatMountContext } from './ChatMountContext';
import DefaultChatMount from './DefaultChatMount';

const HIDDEN_PATHNAMES = ['/settings', '/activity', '/developer'];

export default function ChatRailAside() {
  const pathname = usePathname();
  const { pageClaimed } = useContext(ChatMountContext);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    setHydrated(true);
  }, []);

  const explicitlyHidden =
    !!pathname &&
    HIDDEN_PATHNAMES.some((p) => pathname === p || pathname.startsWith(p + '/'));
  if (explicitlyHidden) return null;

  const hidden = !hydrated || pageClaimed;
  return (
    <aside
      className={`hidden xl:flex border-border-subtle shrink-0 transition-all overflow-hidden ${hidden ? 'basis-0 border-l-0' : 'basis-[clamp(18rem,28vw,24rem)] border-l'}`}
    >
      <DefaultChatMount />
    </aside>
  );
}
