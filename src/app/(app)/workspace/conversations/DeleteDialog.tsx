'use client';

import { useEffect, useState } from 'react';
import type { Conversation } from './types';

// Deleting a conversation is irreversible: the messages are removed from
// disk, not hidden. So it stops and says exactly that, in numbers -- how
// many messages, which thread -- before it will proceed.
//
// The dialog closes EXACTLY ONCE, from a single place (`finish`).

interface Props {
  target: Conversation | null;
  onCancel: () => void;
  onConfirm: (id: string) => Promise<void> | void;
}

export default function DeleteDialog({ target, onCancel, onConfirm }: Props) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!target) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target, busy, onCancel]);

  useEffect(() => {
    setBusy(false);
    setErr('');
  }, [target?.id]);

  if (!target) return null;

  const finish = async () => {
    setBusy(true);
    setErr('');
    try {
      await onConfirm(target.id);
      onCancel();
    } catch (e) {
      setBusy(false);
      setErr(e instanceof Error ? e.message : 'could not delete this conversation');
    }
  };

  const count = target.message_count || 0;
  const name = target.title || 'this conversation';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={() => { if (!busy) onCancel(); }}
    >
      <div
        className="w-full max-w-md rounded-xl border border-hair bg-card shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-start gap-3 border-b border-hair p-5">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-danger bg-panel text-danger">
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round"
                    d="M12 9v2m0 4h.01M5 19h14a2 2 0 001.84-2.75L13.74 4a2 2 0 00-3.5 0l-7.1 12.25A2 2 0 004.99 19z" />
            </svg>
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-body">Delete this conversation?</h2>
            <p className="mt-1 truncate text-xs text-subtle">{name}</p>
          </div>
        </div>

        <div className="space-y-3 p-5 text-xs leading-relaxed text-subtle">
          <p>
            {count > 0
              ? <>Its <span className="font-medium text-body">{count} message{count === 1 ? '' : 's'}</span> will be erased from storage. This cannot be undone.</>
              : <>This thread is empty. Removing it erases its record from storage.</>}
          </p>
          <p>
            If it is the conversation you are currently in, the live chat is cleared
            too and a fresh one starts — on every surface, since they all share it.
          </p>
          {err && (
            <p className="rounded-md border border-danger bg-panel px-3 py-2 text-danger">
              {err}
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-hair p-4">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-lg border border-hair px-3 py-1.5 text-xs text-muted transition-colors hover:bg-raised hover:text-body disabled:opacity-40"
          >
            Keep it
          </button>
          <button
            type="button"
            onClick={() => void finish()}
            disabled={busy}
            className="rounded-lg bg-danger px-3 py-1.5 text-xs font-medium text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {busy ? 'Deleting…' : 'Delete permanently'}
          </button>
        </div>
      </div>
    </div>
  );
}
