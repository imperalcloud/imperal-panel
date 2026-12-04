'use client';
import { usePathname } from 'next/navigation';
import { useMemo } from 'react';

export interface ChatContextValue {
  appId: 'assistant' | 'mail' | 'notes' | 'cases' | 'ext' | 'admin';
  resourceId: string | null;
  assistantName: string;
  avatar: string;
}

// One assistant identity across every surface: Webbee is persistent across
// surfaces (platform architecture). Only the routing fields (appId/resourceId) vary
// per route; the name is uniform and the avatar image is intentionally left to
// the single authoritative source (AssistantAvatar's built-in default, or the
// admin-configured override), no per-route hardcoded names or image paths.
const ASSISTANT_NAME = 'Webbee';

export function useChatContext(): ChatContextValue {
  const pathname = usePathname() || '/';
  return useMemo(() => {
    const parts = pathname.split('/').filter(Boolean);
    const [first, second] = parts;
    const identity = { assistantName: ASSISTANT_NAME, avatar: '' };
    switch (first) {
      case 'mail':
        return { appId: 'mail', resourceId: null, ...identity };
      case 'notes':
        return { appId: 'notes', resourceId: second ?? null, ...identity };
      case 'cases':
        return { appId: 'cases', resourceId: second ?? null, ...identity };
      case 'ext':
        return { appId: 'ext', resourceId: second ?? null, ...identity };
      case 'admin':
        return { appId: 'admin', resourceId: null, ...identity };
      case 'assistant':
      default:
        return { appId: 'assistant', resourceId: null, ...identity };
    }
  }, [pathname]);
}
