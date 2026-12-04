'use client';
import { useState, useEffect } from 'react';

// Module-level cache so the mic + settings don't each re-probe the gateway.
// `/api/voice/voices` is gated by the global master AND the voice:use scope, so
// a non-OK response means voice is unavailable for this user right now.
let _cache: boolean | null = null;

export function useVoiceAvailable(): boolean {
  const [available, setAvailable] = useState<boolean>(_cache ?? false);
  useEffect(() => {
    if (_cache !== null) { setAvailable(_cache); return; }
    let alive = true;
    fetch('/api/voice/voices')
      .then((r) => { _cache = r.ok; if (alive) setAvailable(r.ok); })
      .catch(() => { _cache = false; if (alive) setAvailable(false); });
    return () => { alive = false; };
  }, []);
  return available;
}
