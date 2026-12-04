'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { EMPTY_DOC, readDoc, type BoardsDoc } from './boards';

// The person's boards, read once and saved as they change.
//
// Every change is applied on screen at once and saved a moment later, so
// dragging a card does not send a request per pixel. The save names the
// version it was edited from: if another tab saved first, the account's copy
// wins, it is shown, and the room says so -- two tabs never silently
// overwrite each other.

const SAVE_AFTER_MS = 700;

export type SaveState = 'idle' | 'saving' | 'saved' | 'error' | 'conflict';

export function useBoards() {
  const [doc, setDoc] = useState<BoardsDoc>(EMPTY_DOC);
  const [loaded, setLoaded] = useState(false);
  const [save, setSave] = useState<SaveState>('idle');
  const [problem, setProblem] = useState('');

  const versionRef = useRef(0);
  const docRef = useRef<BoardsDoc>(EMPTY_DOC);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savingRef = useRef(false);
  const dirtyRef = useRef(false);
  const aliveRef = useRef(true);

  const take = useCallback((raw: unknown) => {
    const r = (raw || {}) as Record<string, unknown>;
    versionRef.current = typeof r.version === 'number' ? r.version : 0;
    docRef.current = readDoc(r);
    setDoc(docRef.current);
  }, []);

  useEffect(() => {
    aliveRef.current = true;
    (async () => {
      try {
        const res = await fetch('/api/agents/boards', { cache: 'no-store' });
        if (!aliveRef.current) return;
        if (res.ok) take(await res.json());
        else setProblem('Your boards could not be loaded. Changes will not be saved until they are.');
      } catch {
        if (aliveRef.current) setProblem('Your boards could not be loaded. Changes will not be saved until they are.');
      }
      if (aliveRef.current) setLoaded(true);
    })();
    return () => {
      aliveRef.current = false;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [take]);

  const flush = useCallback(async () => {
    if (savingRef.current) return; // the running save re-checks `dirty` when it lands
    savingRef.current = true;
    dirtyRef.current = false;
    setSave('saving');
    try {
      const res = await fetch('/api/agents/boards', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: versionRef.current, doc: docRef.current }),
      });
      const body = await res.json().catch(() => ({}));
      if (!aliveRef.current) return;
      if (res.ok) {
        versionRef.current = typeof body.version === 'number' ? body.version : versionRef.current + 1;
        setSave('saved');
        setProblem('');
      } else if (res.status === 409) {
        // Another tab saved first: its copy is the account's authority now.
        take(body.detail || {});
        dirtyRef.current = false;
        setSave('conflict');
        setProblem('These boards were changed in another tab. You now see that version; your last change was not saved.');
      } else {
        setSave('error');
        setProblem(typeof body.detail === 'string' ? `Not saved: ${body.detail}` : 'Not saved. Your change is still on screen; it will be tried again with the next one.');
      }
    } catch {
      if (aliveRef.current) {
        setSave('error');
        setProblem('Not saved: the connection failed. Your change is still on screen; it will be tried again with the next one.');
      }
    } finally {
      savingRef.current = false;
      if (aliveRef.current && dirtyRef.current) void flush();
    }
  }, [take]);

  /** Change the boards: shown at once, saved a moment later. */
  const update = useCallback(
    (change: (doc: BoardsDoc) => BoardsDoc) => {
      const next = change(docRef.current);
      if (next === docRef.current) return;
      docRef.current = next;
      setDoc(next);
      dirtyRef.current = true;
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => void flush(), SAVE_AFTER_MS);
    },
    [flush],
  );

  return { doc, loaded, save, problem, update };
}
