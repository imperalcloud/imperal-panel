'use client';
import { useCallback, useRef, useState } from 'react';
import { loadVoicePrefs } from '@/lib/voice-prefs';

const SPEEDS = [1, 1.2, 1.5, 2] as const;

export function useVoicePlayback({ messageId, text, voice }: { messageId?: string; text: string; voice: string }) {
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [speed, setSpeed] = useState<number>(() => loadVoicePrefs().defaultSpeed);
  const [loading, setLoading] = useState(false);
  // The audio could not be made or loaded: the player shows it instead of doing nothing.
  const [failed, setFailed] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const loadPromiseRef = useRef<Promise<HTMLAudioElement> | null>(null);

  const ensureAudio = useCallback(async (): Promise<HTMLAudioElement> => {
    if (audioRef.current) return audioRef.current;
    if (loadPromiseRef.current) return loadPromiseRef.current; // fetch already in-flight, reuse it
    setLoading(true);
    const p = (async () => {
      const r = await fetch('/api/voice/speak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message_id: messageId, text, voice }),
      });
      if (!r.ok) throw new Error('speak ' + r.status);
      const blob = await r.blob();
      const a = new Audio(URL.createObjectURL(blob));
      a.playbackRate = speed;
      a.ontimeupdate = () => setProgress(a.duration ? a.currentTime / a.duration : 0);
      // Event-sourced playing state: the audio element is the authoritative source.
      a.onplay = () => setPlaying(true);
      a.onpause = () => setPlaying(false);
      a.onended = () => { setPlaying(false); setProgress(0); };
      audioRef.current = a;
      return a;
    })();
    loadPromiseRef.current = p;
    try {
      return await p;
    } finally {
      setLoading(false);
      loadPromiseRef.current = null; // cleared; audioRef is now cached so future calls short-circuit
    }
  }, [messageId, text, voice, speed]);

  const toggle = useCallback(async () => {
    setFailed(false);
    try {
      const a = await ensureAudio();
      if (a.paused) {
        // Wrap play() so an autoplay-policy rejection doesn't surface as an
        // unhandled promise rejection. The onplay event drives setPlaying(true).
        await a.play().catch(() => { /* autoplay blocked, stay paused */ });
      } else {
        a.pause();
        // onpause drives setPlaying(false)
      }
    } catch {
      // fetch failed or audio error, loading state already reset in ensureAudio's finally
      setLoading(false);
      setFailed(true);
    }
  }, [ensureAudio]);

  const cycleSpeed = useCallback(() => {
    setSpeed((cur) => {
      const idx = SPEEDS.indexOf(cur as any);
      const next = SPEEDS[(idx === -1 ? 0 : idx + 1) % SPEEDS.length];
      if (audioRef.current) audioRef.current.playbackRate = next;
      return next;
    });
  }, []);

  return { playing, progress, speed, loading, failed, toggle, cycleSpeed };
}
