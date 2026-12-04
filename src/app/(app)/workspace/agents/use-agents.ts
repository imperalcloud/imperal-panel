'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useEvent } from '@/lib/use-events';
import { readRoom, type AgentsRoomData } from './types';

// One read for the whole room: GET /api/agents returns every node and link.
// Never one request per node -- a canvas of thirty sessions must open as fast
// as a canvas of one.
//
// When the read fails the room says so. It never falls back to sample data:
// a made-up canvas that looks alive is worse than an honest "unavailable".

// Terminal and MCP sessions move without any panel event, so the room also
// asks again on a slow timer. Same cadence class as the Ops process poll.
const POLL_MS = 15000;

interface State {
  room: AgentsRoomData | null;
  loading: boolean;
  error: string;
}

export function useAgents() {
  const [state, setState] = useState<State>({ room: null, loading: true, error: '' });
  // A slow answer must never overwrite a newer one that already landed.
  const seqRef = useRef(0);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    const seq = ++seqRef.current;
    let room: AgentsRoomData | null = null;
    let error = '';
    try {
      const res = await fetch('/api/agents', { cache: 'no-store' });
      if (res.ok) {
        room = readRoom(await res.json());
        if (!room) error = 'The room could not be read.';
      } else {
        error = res.status === 401 ? 'Sign in again to see your agents.' : 'Agents are unavailable right now.';
      }
    } catch {
      error = 'Agents are unavailable right now.';
    }
    if (!aliveRef.current || seq !== seqRef.current) return;
    // Keep the last good canvas on a failed refresh; the error line says it is stale.
    setState((s) => ({ room: room || s.room, loading: false, error }));
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(id);
  }, [load]);

  useEvent('task', () => void load());
  useEvent('hub', () => void load());

  return { ...state, refresh: load };
}
