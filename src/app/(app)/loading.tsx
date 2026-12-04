'use client';
import PageChatMount from '@/components/chat/PageChatMount';

/**
 * Root loading fallback for the (app) route group.
 *
 * Critical: must render <PageChatMount /> so the ChatProvider portal target
 * stays mounted during route transitions and async data fetches. Without this,
 * DefaultChatMount (right aside) wins the mount race and ChatClient flashes
 * from the aside to the page center every time a route loads.
 */
export default function AppLoading() {
  return <PageChatMount className="h-full w-full" />;
}
