'use client';

import AppIcon from '@/components/AppIcon';

interface Props {
  taskId: string;
  messagePreview: string;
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

export function TaskPromotedCard({ taskId, messagePreview, appId }: Props) {
  return (
    <div className="my-2 rounded-xl border border-blue-800/30 bg-blue-950/30 overflow-hidden max-w-lg">
      <div className="px-4 py-3">
        <div className="flex items-start gap-2.5">
          <div className="shrink-0 mt-0.5">
            <AppIcon appId={appId} displayName={appDisplayName(appId)} className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium text-blue-300">Task running in background</p>
            <p className="text-xs text-gray-400 mt-0.5 truncate">{messagePreview}</p>
            <p className="text-[10px] text-gray-500 mt-1">You can continue chatting.</p>
          </div>
        </div>
      </div>
      <div className="px-4 py-2 border-t border-blue-800/20 bg-blue-950/20">
        <button
          onClick={() => {
            // Open task drawer by dispatching a custom event
            window.dispatchEvent(new CustomEvent('imperal:open-task-drawer', { detail: { taskId } }));
          }}
          className="text-[10px] text-blue-400 hover:text-blue-300 transition-colors"
        >
          Track in Task Monitor &rarr;
        </button>
      </div>
    </div>
  );
}
