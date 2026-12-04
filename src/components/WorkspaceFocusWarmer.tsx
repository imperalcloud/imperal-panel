'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Anticipatory Context Warming: Proactively notifies the gateway
 * about the user's active workspace or app so relevant context is pre-warmed.
 * Contract Invariant: context-warming contract
 */
export function WorkspaceFocusWarmer() {
  const pathname = usePathname();
  const lastSentRef = useRef<string>('');

  useEffect(() => {
    if (!pathname) return;

    // Detect workspace or app category from URL path
    let targetWorkspace = '';
    if (pathname.startsWith('/workspace/ops')) {
      targetWorkspace = 'ops';
    } else if (pathname.startsWith('/workspace/conversations')) {
      targetWorkspace = 'conversations';
    } else if (pathname.includes('/wordpress') || pathname.includes('/wp')) {
      targetWorkspace = 'wordpress';
    } else if (pathname.includes('/billing') || pathname.includes('/finance')) {
      targetWorkspace = 'billing';
    } else if (pathname.includes('/tasks') || pathname.includes('/vikunja')) {
      targetWorkspace = 'tasks';
    } else if (pathname.includes('/activity')) {
      targetWorkspace = 'activity';
    }

    if (!targetWorkspace || lastSentRef.current === targetWorkspace) {
      return;
    }

    lastSentRef.current = targetWorkspace;

    // Send lightweight asynchronous focus beacon
    fetch('/api/focus', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workspace: targetWorkspace }),
    }).catch(() => {
      // Non-blocking background warmup
    });
  }, [pathname]);

  return null;
}
