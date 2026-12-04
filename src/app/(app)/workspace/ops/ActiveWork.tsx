'use client';

import TaskCard, { type TaskData } from '@/components/tasks/TaskCard';
import ProcessCard, { type ProcessData } from '@/components/tasks/ProcessCard';

// "What is happening right now" -- the top of the room.
//
// Uses the tray's own cards on purpose. The tray answers "is anything busy?"
// in a glance; this room answers "what exactly, and can I stop it?" in full.
// Same cards, so a task looks identical in both places and cancel behaves
// identically too -- one definition of a task, two depths of view.

interface Props {
  tasks: TaskData[];
  processes: ProcessData[];
  onCancel: (taskId: string) => void;
}

function SectionTitle({ children, count }: { children: React.ReactNode; count?: number }) {
  return (
    <div className="flex items-baseline gap-2 px-3 py-2">
      <h2 className="text-[11px] font-medium uppercase tracking-wide text-muted">{children}</h2>
      {typeof count === 'number' && count > 0 ? (
        <span className="text-[11px] tabular-nums text-subtle">{count}</span>
      ) : null}
    </div>
  );
}

export default function ActiveWork({ tasks, processes, onCancel }: Props) {
  const running = tasks.filter((t) => t.status === 'running' || t.status === 'promoted');

  return (
    <div className="flex flex-col">
      <SectionTitle count={running.length}>Running now</SectionTitle>

      {running.length === 0 ? (
        <p className="px-3 pb-3 text-xs text-subtle">
          Nothing is running. Quiet is the correct state.
        </p>
      ) : (
        <div className="border-y border-hair">
          {running.map((t) => (
            <TaskCard key={t.task_id} task={t} onCancel={onCancel} />
          ))}
        </div>
      )}

      {processes.length > 0 ? (
        <>
          <SectionTitle count={processes.length}>Background processes</SectionTitle>
          <div className="border-t border-hair">
            {processes.map((p) => (
              <ProcessCard key={p.name} process={p} />
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
