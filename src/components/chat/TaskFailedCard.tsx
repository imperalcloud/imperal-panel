'use client';

import AppIcon from '@/components/AppIcon';

interface Props {
  taskId: string;
  error: string;
  appId: string;
}

function appDisplayName(appId: string): string {
  const names: Record<string, string> = {
    mail: 'Mail Client',
    notes: 'Notes',
    admin: 'Admin',
    'sharelock-v2': 'Sharelock',
  };
  return names[appId] || appId;
}

export function TaskFailedCard({ taskId, error, appId }: Props) {
  async function handleRetry() {
    try {
      const res = await fetch(`/api/tasks/${taskId}/retry`, { method: 'POST' });
      if (!res.ok) {
        console.error('Retry failed');
      }
    } catch {}
  }

  return (
    <div className="my-2 rounded-xl border border-red-800/30 bg-red-950/30 overflow-hidden max-w-lg">
      <div className="px-4 py-3">
        <div className="flex items-start gap-2.5">
          <div className="shrink-0 mt-0.5">
            <AppIcon appId={appId} displayName={appDisplayName(appId)} className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium text-red-300">Task failed</p>
            <p className="text-xs text-gray-400 mt-0.5 break-words" style={{ overflowWrap: 'anywhere' }}>
              {error}
            </p>
          </div>
        </div>
      </div>
      <div className="px-4 py-2 border-t border-red-800/20 bg-red-950/20">
        <button
          onClick={handleRetry}
          className="text-[10px] px-2.5 py-1 rounded-md bg-red-600/80 hover:bg-red-500 text-white transition-colors"
        >
          Retry
        </button>
      </div>
    </div>
  );
}
