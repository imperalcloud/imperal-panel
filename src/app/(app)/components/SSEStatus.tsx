'use client';
import { useSSEStatus } from '@/lib/use-events';
import Tooltip from '@/components/chat/Tooltip';

export default function SSEStatus() {
  const status = useSSEStatus();
  const colors = {
    connected: 'bg-green-500',
    reconnecting: 'bg-yellow-500 animate-pulse',
    disconnected: 'bg-red-500',
  };
  const labels = {
    connected: 'Connected',
    reconnecting: 'Reconnecting...',
    disconnected: 'Offline',
  };
  return (
    <Tooltip text={labels[status]} side="bottom">
      <span className={`w-2 h-2 rounded-full shrink-0 ${colors[status]} cursor-default`} />
    </Tooltip>
  );
}
