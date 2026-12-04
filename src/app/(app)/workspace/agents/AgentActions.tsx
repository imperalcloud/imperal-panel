'use client';

import { useEffect, useState } from 'react';
import type { AgentNode } from './types';

// What you can do to one agent from its panel: answer it, hand it a task,
// correct its course, stop it.
//
// Only an open terminal session can be reached from here today, and only
// when you allowed the panel to control that tab -- the same per-tab consent
// Telegram uses. The switch is right here, and it never turns mirroring on.
// Every outcome is said in words: sent, queued for an idle terminal, refused
// and why. A button never pretends.

interface Props {
  node: AgentNode;
  onDone: () => void;
}

type Note = { tone: 'ok' | 'bad'; text: string } | null;

async function act(id: string, action: string, text?: string): Promise<{ status: number; body: Record<string, unknown> }> {
  try {
    const res = await fetch('/api/agents/act', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, action, text }),
    });
    return { status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, unknown> };
  } catch {
    return { status: 0, body: {} };
  }
}

function why(status: number, body: Record<string, unknown>): string {
  const detail = typeof body.detail === 'string' ? body.detail : typeof body.error === 'string' ? body.error : '';
  if (status === 0) return 'The connection failed. Nothing was sent.';
  if (status === 403) return detail || 'The panel is not allowed to do this.';
  if (status === 409) return detail || 'This session cannot take it right now.';
  return detail || `It did not go through (${status}).`;
}

export default function AgentActions({ node, onDone }: Props) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState<Note>(null);
  const [sureStop, setSureStop] = useState(false);

  // Another agent picked: a note about the previous one must not linger.
  useEffect(() => {
    setText('');
    setNote(null);
    setSureStop(false);
  }, [node.id]);

  if (node.kind !== 'session' || typeof node.online !== 'boolean') {
    return (
      <div className="border-t border-hair px-4 py-3 text-[11px] text-muted">
        This agent cannot be reached from the panel yet. Only open terminal sessions can; the others are next.
      </div>
    );
  }

  const run = async (action: string, body?: string) => {
    setBusy(action);
    setNote(null);
    const r = await act(node.id, action, body);
    setBusy('');
    if (r.status === 200 && r.body.ok !== false) {
      if (action === 'send') {
        setText('');
        setNote({ tone: 'ok', text: r.body.superseded_consent ? 'Sent. An approval it was waiting for was declined by this new instruction.' : 'Sent. It will take it at its next step.' });
      } else if (action === 'stop') {
        setSureStop(false);
        setNote({ tone: 'ok', text: 'Stop requested. It ends at its next step.' });
      } else {
        setNote({ tone: 'ok', text: action === 'allow' ? 'The panel may now write to this tab and stop it.' : 'The panel can no longer control this tab.' });
      }
      onDone();
    } else if (r.status === 202) {
      setText('');
      setNote({ tone: 'ok', text: 'Queued. Its terminal is idle and will pick it up.' });
      onDone();
    } else {
      setNote({ tone: 'bad', text: why(r.status, r.body) });
    }
  };

  const label = node.state === 'wait' ? 'Answer it' : node.state === 'idle' ? 'Give it a task' : 'Write to it';
  const hint = node.state === 'wait' ? 'Your answer…' : node.state === 'idle' ? 'What should it do…' : 'Ask how it is going, or correct its course…';

  return (
    <div className="border-t border-hair px-4 py-3">
      <h3 className="mb-2 text-[11px] font-medium uppercase tracking-wide text-muted">{label}</h3>
      {node.control ? (
        <>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={hint}
            rows={3}
            aria-label={label}
            className="w-full resize-y rounded-lg border border-hair bg-raised px-2.5 py-2 text-xs text-body placeholder:text-muted focus:border-primary focus:outline-none"
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button type="button" disabled={!text.trim() || !!busy} onClick={() => void run('send', text)} className="min-h-9 rounded-lg bg-primary px-3 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-50">
              {busy === 'send' ? 'Sending…' : 'Send'}
            </button>
            {node.state === 'work' ? (
              sureStop ? (
                <button type="button" disabled={!!busy} onClick={() => void run('stop')} className="min-h-9 rounded-lg border border-danger px-3 text-xs text-danger">
                  {busy === 'stop' ? 'Stopping…' : 'Yes, stop it'}
                </button>
              ) : (
                <button type="button" onClick={() => setSureStop(true)} className="min-h-9 rounded-lg border border-hair px-3 text-xs text-body hover:bg-raised">
                  Stop
                </button>
              )
            ) : null}
            <button type="button" disabled={!!busy} onClick={() => void run('deny')} className="ml-auto text-[11px] text-muted hover:text-body hover:underline">
              Turn panel control off
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="text-xs text-muted">
            The panel is not allowed to control this tab yet. Allowing it lets you write to this session and stop it from here. It does not turn on mirroring to Telegram.
          </p>
          <button type="button" disabled={!!busy} onClick={() => void run('allow')} className="mt-2 min-h-9 rounded-lg bg-primary px-3 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-50">
            {busy === 'allow' ? 'Allowing…' : 'Allow the panel to control this tab'}
          </button>
        </>
      )}
      {note ? (
        <p role="status" className={`mt-2 text-[11px] ${note.tone === 'ok' ? 'text-body' : 'text-danger'}`}>{note.text}</p>
      ) : null}
    </div>
  );
}
