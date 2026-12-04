'use client';

import AppIcon from '@/components/AppIcon';

export interface TaskData {
  task_id: string;
  app_id: string;
  message_preview: string;
  status: 'running' | 'promoted' | 'completed' | 'failed' | 'cancelled';
  progress: number;
  progress_message: string;
  created_at: number;
  completed_at: number | null;
  duration_ms: number | null;
  visible: boolean;
  /**
   * Non-empty => this action belongs to an automation run rather than
   * something the user just typed. Optional: chat actions omit it, and
   * a backend that predates the tag simply never sends it.
   */
  automation_rule_id?: string;
}

function timeAgo(ts: number): string {
  // ts from Python time.time() is in seconds, convert to ms
  const tsMs = ts < 1e12 ? ts * 1000 : ts;
  const diff = Math.floor((Date.now() - tsMs) / 1000);
  if (diff < 0) return 'just now';
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ${diff % 60}s ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ${Math.floor((diff % 3600) / 60)}m ago`;
  return `${Math.floor(diff / 86400)}d ago`;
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

interface Props {
  task: TaskData;
  onCancel: (taskId: string) => void;
}

export default function TaskCard({ task, onCancel }: Props) {
  const isActive = task.status === 'running' || task.status === 'promoted';
  const isCompleted = task.status === 'completed';
  const isFailed = task.status === 'failed';
  const isCancelled = task.status === 'cancelled';

  return (
    <div className="px-3 py-2.5 border-b border-zinc-800/50 last:border-b-0 hover:bg-zinc-800/30 transition-colors">
      <div className="flex items-start gap-2.5">
        {/* Extension icon */}
        <div className="shrink-0 mt-0.5">
          <AppIcon appId={task.app_id} displayName={appDisplayName(task.app_id)} className="w-5 h-5" />
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          {/* Message preview */}
          <p className="text-xs text-gray-200 truncate">{task.message_preview}</p>

          {/* App + time */}
          <div className="flex items-center gap-1.5 mt-0.5">
            {/* An unattended run says so, so the row is never mistaken for
                something the user just did. Absent for chat actions. */}
            {task.automation_rule_id ? (
              <span
                title={`Automation rule ${task.automation_rule_id}`}
                className="inline-flex items-center rounded px-1 py-px text-[9px] font-medium uppercase tracking-wide bg-violet-500/15 text-violet-300 ring-1 ring-inset ring-violet-500/30"
              >
                Automation
              </span>
            ) : null}
            <span className="text-[10px] text-gray-500">{appDisplayName(task.app_id)}</span>
            <span className="text-[10px] text-gray-600">·</span>
            <span className="text-[10px] text-gray-500">{timeAgo(task.created_at)}</span>
            {task.duration_ms != null && (
              <>
                <span className="text-[10px] text-gray-600">·</span>
                <span className="text-[10px] text-gray-500">
                  {task.duration_ms < 1000
                    ? `${task.duration_ms}ms`
                    : `${(task.duration_ms / 1000).toFixed(1)}s`}
                </span>
              </>
            )}
          </div>

          {/* Progress bar, only when active and progress > 0 */}
          {isActive && task.progress > 0 && (
            <div className="mt-1.5">
              <div className="h-1 bg-zinc-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-500 rounded-full transition-all duration-300"
                  style={{ width: `${Math.min(task.progress, 100)}%` }}
                />
              </div>
              {task.progress_message && (
                <p className="text-[10px] text-gray-500 mt-0.5">{task.progress_message}</p>
              )}
            </div>
          )}

          {/* Spinner, active with no progress */}
          {isActive && task.progress === 0 && (
            <div className="flex items-center gap-1.5 mt-1">
              <svg className="w-3 h-3 text-blue-400 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              <span className="text-[10px] text-gray-400">
                {task.progress_message || 'Working...'}
              </span>
            </div>
          )}
        </div>

        {/* Status / action */}
        <div className="shrink-0 flex items-center">
          {isActive && (
            <button
              onClick={() => onCancel(task.task_id)}
              className="text-[10px] text-red-400 hover:text-red-300 px-1.5 py-0.5 rounded hover:bg-red-900/20 transition-colors"
            >
              Cancel
            </button>
          )}
          {isCompleted && (
            <svg className="w-4 h-4 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          )}
          {isFailed && (
            <svg className="w-4 h-4 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          )}
          {isCancelled && (
            <span className="text-[10px] text-gray-500">Cancelled</span>
          )}
        </div>
      </div>
    </div>
  );
}
