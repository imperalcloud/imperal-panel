'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useEvent } from '@/lib/use-events';
import TaskCard, { TaskData } from './TaskCard';
import { useSession } from '@/lib/use-session';
import ProcessCard, { ProcessData } from './ProcessCard';
import ActivityFlow from '@/components/chat/ActivityFlow';
import { useTurnActivity, setTurnJournalEntry } from '@/lib/turn-activity';

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function SystemMonitor({ open, onClose }: Props) {
  const [tasks, setTasks] = useState<TaskData[]>([]);
  const [processes, setProcesses] = useState<ProcessData[]>([]);
  const session = useSession();
  const turn = useTurnActivity();

  // step/A5: background work (task-promoted / automations), state_changed
  // stays a re-fetch ping (SSE event format); steps come from the activity API.
  useEvent('hub', () => {
    fetch('/api/activity/recent', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { turns?: string[] } | null) => {
        (d?.turns ?? []).slice(0, 5).forEach((ref) => {
          fetch(`/api/activity/turns/${encodeURIComponent(ref)}`, { cache: 'no-store' })
            .then((r) => (r.ok ? r.json() : null))
            .then((idx: any) => {
              if (!idx?.steps?.length) return;
              setTurnJournalEntry({
                key: ref,
                endedAt: idx.steps[idx.steps.length - 1]?.ts_ms || Date.now(),
                steps: idx.steps.map((s: any) => ({
                  call_id: s.step_id, app_id: s.app_id, tool: s.tool,
                  intent: s.intent || 'read', ok: s.ok, duration_ms: s.duration_ms,
                })),
              });
            })
            .catch(() => {});
        });
      })
      .catch(() => {});
  });
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [loadingProcesses, setLoadingProcesses] = useState(false);
  const [actionStats, setActionStats] = useState<{used: number; limit: number} | null>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const processInterval = useRef<ReturnType<typeof setInterval> | null>(null);

  // Fetch active tasks when opened
  useEffect(() => {
    if (!open) return;
    setLoadingTasks(true);
    fetch('/api/tasks/active')
      .then(r => {
        if (!r.ok) throw new Error('Failed');
        return r.json();
      })
      .then(data => {
        const list = Array.isArray(data) ? data : data?.tasks || [];
        setTasks(list);
      })
      .catch(() => setTasks([]))
      .finally(() => setLoadingTasks(false));
  }, [open]);

  // Fetch processes when opened, refresh every 30s
  useEffect(() => {
    if (!open) return;

    function fetchProcesses() {
      setLoadingProcesses(true);
      fetch('/api/processes')
        .then(r => {
          if (!r.ok) throw new Error('Failed');
          return r.json();
        })
        .then(data => {
          const list = Array.isArray(data) ? data : data?.processes || [];
          setProcesses(list);
        })
        .catch(() => setProcesses([]))
        .finally(() => setLoadingProcesses(false));
    }

    fetchProcesses();

    // Also fetch action stats
    fetch('/api/actions/stats')
      .then(r => r.ok ? r.json() : null)
      .then(data => { if (data) setActionStats({ used: data.used ?? 0, limit: data.limit ?? 0 }); })
      .catch(() => {});

  }, [open]);

  // Live SSE stream for background processes (zero polling)
  useEvent('process', useCallback((event) => {
    const data = event.data as any;
    if (!data) return;
    setProcesses(prev => {
      const name = data.name || data.process_name;
      if (!name) return prev;
      const existing = prev.find(p => p.name === name);
      if (existing) {
        return prev.map(p => p.name === name ? { ...p, ...data } : p);
      }
      return [data as ProcessData, ...prev];
    });
  }, []));

  // Listen to SSE task events, filtered by current user
  const currentUserId = session?.imperal_id || session?.user_id || '';
  useEvent('task', useCallback((event) => {
    const action = event.action;
    const taskData = event.data as unknown as Partial<TaskData> & { user_id?: string };

    // Tenant isolation: only show MY tasks, not other users'
    if (currentUserId && taskData.user_id && taskData.user_id !== currentUserId) return;

    if (action === 'promoted' && taskData.task_id) {
      setTasks(prev => {
        const exists = prev.some(t => t.task_id === taskData.task_id);
        if (exists) return prev;
        const newTask: TaskData = {
          task_id: taskData.task_id!,
          app_id: taskData.app_id || '',
          message_preview: taskData.message_preview || '',
          status: 'promoted',
          progress: 0,
          progress_message: '',
          created_at: taskData.created_at || Date.now(),
          completed_at: null,
          duration_ms: null,
          visible: true,
          // Carried from the event so the row is tagged the moment it
          // appears -- no follow-up fetch, no flash of an untagged row.
          automation_rule_id: taskData.automation_rule_id || '',
        };
        return [newTask, ...prev];
      });
    } else if (action === 'progress' && taskData.task_id) {
      setTasks(prev => prev.map(t =>
        t.task_id === taskData.task_id
          ? { ...t, progress: taskData.progress ?? t.progress, progress_message: taskData.progress_message ?? t.progress_message }
          : t
      ));
    } else if ((action === 'completed' || action === 'failed' || action === 'cancelled') && taskData.task_id) {
      setTasks(prev => prev.map(t =>
        t.task_id === taskData.task_id
          ? { ...t, status: action as TaskData['status'], completed_at: Date.now(), duration_ms: taskData.duration_ms ?? null }
          : t
      ));
    }
  }, [currentUserId]));


  // Live update action stats on hub events (tool_executed)
  useEvent('hub', useCallback(() => {
    fetch('/api/actions/stats')
      .then(r => r.ok ? r.json() : null)
      .then(data => { if (data) setActionStats({ used: data.used ?? 0, limit: data.limit ?? 0 }); })
      .catch(() => {});
  }, []));
  // Close on ESC
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open, onClose]);

  // Close on click outside
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (drawerRef.current && !drawerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const timer = setTimeout(() => document.addEventListener('mousedown', handler), 100);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('mousedown', handler);
    };
  }, [open, onClose]);

  async function handleCancel(taskId: string) {
    try {
      const res = await fetch(`/api/tasks/${taskId}/cancel`, { method: 'POST' });
      if (res.ok) {
        setTasks(prev => prev.map(t =>
          t.task_id === taskId ? { ...t, status: 'cancelled' as const, completed_at: Date.now() } : t
        ));
      }
    } catch {}
  }

  if (!open) return null;

  const activeTasks = tasks.filter(t => t.status === 'running' || t.status === 'promoted');
  const recentTasks = tasks.filter(t => t.status !== 'running' && t.status !== 'promoted');
  const runningProcesses = processes.filter(p => p.status === 'running');

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 bg-black/30 z-40" />

      {/* Drawer */}
      <div
        ref={drawerRef}
        className="fixed right-0 top-0 h-full w-80 bg-zinc-900 border-l border-zinc-700/50 z-50 flex flex-col shadow-2xl animate-in slide-in-from-right duration-200"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800">
          <h2 className="text-sm font-medium text-gray-200">System Monitor</h2>
          <button
            onClick={onClose}
            className="w-6 h-6 flex items-center justify-center rounded-md hover:bg-zinc-800 transition-colors"
          >
            <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto">
          {/* Section 1: TASKS */}
          <div>
            <div className="px-3 py-2 text-[10px] font-medium text-gray-500 uppercase tracking-wider bg-zinc-800/50 flex items-center justify-between">
              <span>Tasks</span>
              {activeTasks.length > 0 && (
                <span className="text-blue-400 normal-case">
                  {activeTasks.length} running
                </span>
              )}
            </div>

            {loadingTasks && (
              <div className="flex items-center justify-center py-6">
                <svg className="w-4 h-4 text-blue-400 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              </div>
            )}

            {!loadingTasks && tasks.length === 0 && (
              <div className="flex flex-col items-center justify-center py-6 text-gray-600">
                <svg className="w-6 h-6 mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                </svg>
                <span className="text-[10px]">No active tasks</span>
              </div>
            )}

            {activeTasks.map(task => (
              <TaskCard key={task.task_id} task={task} onCancel={handleCancel} />
            ))}
            {recentTasks.length > 0 && (
              <>
                <div className="px-3 py-1 text-[10px] text-zinc-600 bg-zinc-800/20">Recent</div>
                {recentTasks.map(task => (
                  <TaskCard key={task.task_id} task={task} onCancel={handleCancel} />
                ))}
              </>
            )}
          </div>

          {/* Section 2: OPERATIONS */}
          <div>
            <div className="px-3 py-2 text-[10px] font-medium text-gray-500 uppercase tracking-wider bg-zinc-800/50 flex items-center justify-between">
              <span>Operations</span>
              {runningProcesses.length > 0 && (
                <span className="text-green-400 normal-case">
                  {runningProcesses.length} active
                </span>
              )}
            </div>

            {turn.active && turn.steps.length > 0 && (
              <div className="px-3 py-2 border-b border-zinc-800/50">
                <ActivityFlow steps={turn.steps} phase={turn.phase} />
              </div>
            )}
            {turn.journal.length > 0 && (
              <div className="max-h-64 overflow-y-auto border-b border-zinc-800/50">
                {turn.journal.map((rec, i) => (
                  <div key={rec.key || rec.endedAt || i} className="px-3 py-2 border-b border-zinc-800/30 last:border-b-0">
                    <div className="text-[10px] text-gray-600 mb-1">
                      {new Date(rec.endedAt).toLocaleTimeString()}
                    </div>
                    <ActivityFlow steps={rec.steps} phase={null} />
                  </div>
                ))}
              </div>
            )}
            {loadingProcesses && processes.length === 0 && (
              <div className="flex items-center justify-center py-6">
                <svg className="w-4 h-4 text-blue-400 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              </div>
            )}

            {!loadingProcesses && processes.length === 0 && (
              <div className="flex flex-col items-center justify-center py-6 text-gray-600">
                <span className="text-[10px]">No active processes, send a message to start</span>
              </div>
            )}

            {processes.map((proc, i) => (
              <ProcessCard key={`${proc.name}-${i}`} process={proc} />
            ))}
          </div>

          {/* Section 3: ACTIONS */}
          <div>
            <div className="px-3 py-2 text-[10px] font-medium text-gray-500 uppercase tracking-wider bg-zinc-800/50">
              Actions
            </div>
            <div className="px-3 py-2.5">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] text-zinc-500 uppercase tracking-wider font-medium">This month</span>
                <span className="text-xs tabular-nums font-medium text-zinc-300">
                  {actionStats ? `${actionStats.used}${actionStats.limit > 0 ? ` / ${actionStats.limit}` : ' actions'}` : '...'}
                </span>
              </div>
              {actionStats && actionStats.limit > 0 && (
                <div className="h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      actionStats.used / actionStats.limit > 0.8 ? 'bg-yellow-500' : 'bg-blue-500'
                    }`}
                    style={{ width: `${Math.min(100, (actionStats.used / actionStats.limit) * 100)}%` }}
                  />
                </div>
              )}
            </div>
            <div className="px-3 pb-3">
              <a
                href="/activity" onClick={(e) => { e.preventDefault(); onClose(); window.location.href = "/activity"; }}
                className="text-[11px] text-blue-400 hover:text-blue-300 transition-colors"
              >
                View full activity log &rarr;
              </a>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
