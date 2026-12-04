'use client';

import { useCallback, useState } from 'react';
import { useOps } from './use-ops';
import ActiveWork from './ActiveWork';
import RunList from './RunList';
import RunDetail from './RunDetail';

// The Ops room: what is running, what ran, and what broke.
//
// Composition mirrors Conversations on purpose -- two panes on a desktop, ONE at a
// time on a phone, back arrow returns to the list. Two workspace rooms that
// navigate differently teach the user nothing; two rooms that navigate the
// same way teach them once.
//
// Everything here is read from endpoints that already existed for the tray
// monitor. The room adds depth, not a second authoritative source.

export default function OpsRoom() {
  const ops = useOps();
  const [selectedRef, setSelectedRef] = useState<string | null>(null);

  const selected = ops.runs.find((r) => r.ref === selectedRef) || null;

  const handleBack = useCallback(() => setSelectedRef(null), []);

  const runningCount = ops.tasks.filter(
    (t) => t.status === 'running' || t.status === 'promoted',
  ).length;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <header className="mb-3 flex items-baseline gap-3 px-1">
        <h1 className="text-lg font-semibold text-body">Ops</h1>
        <p className="hidden text-xs text-subtle sm:block">
          Runs, deploys and what broke
        </p>
        {runningCount > 0 ? (
          <span className="ml-auto flex items-center gap-1.5 text-[11px] text-success">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-success" />
            {runningCount} running
          </span>
        ) : null}
        <button
          type="button"
          onClick={ops.refresh}
          className={`rounded px-2 py-1 text-[11px] text-muted transition-colors hover:bg-raised hover:text-body ${
            runningCount > 0 ? '' : 'ml-auto'
          }`}
        >
          Refresh
        </button>
      </header>

      {ops.error ? (
        <p className="mb-2 rounded border border-danger bg-card px-3 py-2 text-xs text-danger">
          {ops.error}
        </p>
      ) : null}

      <div className="flex min-h-0 flex-1 gap-4 overflow-hidden">
        {/* LEFT: live work + the run history. Hidden on a phone once a run
            is open, exactly like the Conversations thread list. */}
        <aside
          className={`min-h-0 w-full shrink-0 flex-col overflow-y-auto rounded-lg border border-hair bg-card sm:flex sm:w-80 ${
            selectedRef ? 'hidden' : 'flex'
          }`}
        >
          <ActiveWork tasks={ops.tasks} processes={ops.processes} onCancel={ops.cancel} />

          <div className="mt-1 border-t border-hair">
            <div className="px-3 py-2">
              <h2 className="text-[11px] font-medium uppercase tracking-wide text-muted">
                Recent runs
              </h2>
            </div>
            <RunList
              runs={ops.runs}
              selectedRef={selectedRef}
              onSelect={setSelectedRef}
              loading={ops.loading}
            />
          </div>
        </aside>

        {/* RIGHT: the opened run. */}
        <section
          className={`min-h-0 flex-1 overflow-hidden rounded-lg border border-hair bg-card ${
            selectedRef ? 'flex' : 'hidden sm:flex'
          }`}
        >
          <div className="min-w-0 flex-1">
            <RunDetail run={selected} onBack={handleBack} />
          </div>
        </section>
      </div>
    </div>
  );
}
