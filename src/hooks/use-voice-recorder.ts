'use client';
import { useCallback, useRef, useState } from 'react';

type State = 'idle' | 'recording' | 'error';

type AudioContextCtor = typeof AudioContext;

/** Resolve a usable AudioContext constructor, or null (SSR / jsdom / unsupported). */
function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

export function useVoiceRecorder() {
  const [state, setState] = useState<State>('idle');
  const [elapsedMs, setElapsedMs] = useState(0);
  // Live-level analyser exposed to consumers (waveform). Null when Web Audio
  // is unavailable (SSR / jsdom / unsupported browser), consumers must fall back.
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);

  const teardownAudioGraph = useCallback(() => {
    try { sourceRef.current?.disconnect(); } catch {}
    try {
      const ctx = audioCtxRef.current;
      if (ctx && ctx.state !== 'closed') void ctx.close();
    } catch {}
    sourceRef.current = null;
    audioCtxRef.current = null;
    setAnalyser(null);
  }, []);

  const cleanup = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    teardownAudioGraph();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    recRef.current = null;
  }, [teardownAudioGraph]);

  // Build a guarded Web Audio analyser graph from the live stream. Failures are
  // swallowed: the recorder still works, the waveform just falls back to CSS.
  const setupAnalyser = useCallback((stream: MediaStream) => {
    const Ctor = getAudioContextCtor();
    if (!Ctor) return;
    try {
      const ctx = new Ctor();
      const source = ctx.createMediaStreamSource(stream);
      const node = ctx.createAnalyser();
      node.fftSize = 64;
      node.smoothingTimeConstant = 0.7;
      source.connect(node);
      audioCtxRef.current = ctx;
      sourceRef.current = source;
      setAnalyser(node);
    } catch {
      teardownAudioGraph();
    }
  }, [teardownAudioGraph]);

  const start = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      setupAnalyser(stream);
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (e: BlobEvent) => { if (e.data?.size) chunksRef.current.push(e.data); };
      recRef.current = rec;
      rec.start();
      setState('recording');
      const t0 = Date.now();
      setElapsedMs(0);
      timerRef.current = setInterval(() => setElapsedMs(Date.now() - t0), 200);
    } catch {
      cleanup();
      setState('error');
    }
  }, [setupAnalyser, cleanup]);

  const stop = useCallback(async (): Promise<Blob | null> => {
    const rec = recRef.current;
    if (!rec) { setState('idle'); return null; }
    return new Promise((resolve) => {
      rec.onstop = () => {
        const blob = chunksRef.current.length ? new Blob(chunksRef.current, { type: 'audio/webm' }) : null;
        cleanup();
        setState('idle');
        resolve(blob);
      };
      rec.stop();
    });
  }, [cleanup]);

  const cancel = useCallback(() => { try { recRef.current?.stop(); } catch {} cleanup(); setState('idle'); }, [cleanup]);

  return { state, elapsedMs, analyser, start, stop, cancel };
}
