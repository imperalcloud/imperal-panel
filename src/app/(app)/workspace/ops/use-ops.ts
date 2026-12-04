'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useEvent } from '@/lib/use-events';
import type { TaskData } from '@/components/tasks/TaskCard';
import type { ProcessData } from '@/components/tasks/ProcessCard';
import { toTurnRun, type RecentTurns, type TurnIndex, type TurnRun } from './types';

// One place that knows how to assemble "what is running, what broke".
//
// Every endpoint here already exists and is already used by the tray monitor.
// The room does NOT get its own API surface: a second way to ask the same
// question is a second answer waiting to disagree with the first.
//
// The tray monitor is a GLANCE (is anything busy?). This room is the FULL
// READ (what ran, in what order, what failed, how long). Same data, different
// depth -- which is why the hook lives here and the cards are imported.

const RECENT_LIMIT = 12;      // turns fetched for the runs list
const PROCESS_POLL_MS = 30000; // same cadence the tray uses

interface OpsState {
  tasks: TaskData[];
  processes: ProcessData[];
  runs: TurnRun[];
  loading: boolean;
  error: string;
}

const EMPTY: OpsState = {
  tasks: [],
  processes: [],
  runs: [],
  loading: true,
  error: '',
};

async function getJSON<T>(url: string, signal?: AbortSignal): Promise<T | null> {
  try {
    const res = await fetch(url, { cache: 'no-store', signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export function useOps() {
  const [state, setState] = useState<OpsState>(EMPTY);

  // Same guard as the Conversations room: a slow answer must never overwrite a
  // newer one that already landed.
  const seqRef = useRef(0);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const loadTasks = useCallback(async () => {
    const data = await getJSON<TaskData[] | { tasks?: TaskData[] }>('/api/tasks/active');
    if (!aliveRef.current) return;
    const list = Array.isArray(data) ? data : data?.tasks || [];
    setState((s) => ({ ...s, tasks: list }));
  }, []);

  const loadProcesses = useCallback(async () => {
    // Two shapes on purpose: the route forwards whatever the gateway sends,
    // and the tray monitor has accepted both an array and {processes:[...]}
    // since it was written. Accepting only one of them is how this pane ends
    // up silently empty while the tray shows work -- same data, two readers,
    // one of them wrong.
    const data = await getJSON<ProcessData[] | { processes?: ProcessData[] }>('/api/processes');
    if (!aliveRef.current) return;
    const list = Array.isArray(data) ? data : data?.processes || [];
    setState((s) => ({ ...s, processes: list }));
  }, []);

  const loadRuns = useCallback(async () => {
    const seq = ++seqRef.current;
    const recent = await getJSON<RecentTurns>('/api/activity/recent');
    const refs = (recent?.turns ?? []).slice(0, RECENT_LIMIT);
    if (refs.length === 0) {
      if (aliveRef.current && seq === seqRef.current) {
        setState((s) => ({ ...s, runs: [] }));
      }
      return;
    }

    // Parallel, not sequential: 12 serial round-trips is how a "fast" room
    // ends up feeling exactly like the one we just fixed.
    const indexes = await Promise.all(
      refs.map((ref) => getJSON<TurnIndex>(`/api/activity/turns/${encodeURIComponent(ref)}`)),
    );
    if (!aliveRef.current || seq !== seqRef.current) return;

    const runs = refs
      .map((ref, i) => (indexes[i] ? toTurnRun(ref, indexes[i] as TurnIndex) : null))
      .filter((r): r is TurnRun => r !== null)
      .sort((a, b) => b.endedAt - a.endedAt);

    setState((s) => ({ ...s, runs }));
  }, []);

  const refresh = useCallback(async () => {
    setState((s) => ({ ...s, error: '' }));
    await Promise.all([loadTasks(), loadProcesses(), loadRuns()]);
    if (aliveRef.current) setState((s) => ({ ...s, loading: false }));
  }, [loadTasks, loadProcesses, loadRuns]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Live, not polled: the backend already tells us when something changed.
  // 'task' covers promoted/progress/completed/failed, 'hub' covers a turn
  // finishing -- the same two scopes the tray listens to.
  useEvent('task', () => {
    void loadTasks();
  });
  useEvent('hub', () => {
    void loadRuns();
  });

  // Processes have no event scope of their own; a slow poll is honest here.
  useEffect(() => {
    const id = setInterval(() => void loadProcesses(), PROCESS_POLL_MS);
    return () => clearInterval(id);
  }, [loadProcesses]);

  const cancel = useCallback(
    async (taskId: string) => {
      try {
        await fetch(`/api/tasks/${encodeURIComponent(taskId)}/cancel`, { method: 'POST' });
      } finally {
        // Refetch either way: a failed cancel that silently leaves the card
        // looking cancelled is worse than showing it still running.
        await loadTasks();
      }
    },
    [loadTasks],
  );

  return { ...state, refresh, cancel };
}
