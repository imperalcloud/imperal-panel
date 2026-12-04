'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useVoiceRecorder } from '@/hooks/use-voice-recorder';
import Waveform from './Waveform';

interface Props {
  onTranscript: (text: string) => void;
  onError?: () => void;
  /** Called with true while recording OR transcribing, false when idle. */
  onActiveChange?: (active: boolean) => void;
}

/** Local view phase, layered on top of the hook's recorder state. */
type Phase = 'idle' | 'recording' | 'transcribing';

/** Format milliseconds as m:ss (e.g. 7000 → "0:07") */
function fmtMs(ms: number): string {
  const total = Math.floor(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function VoiceRecorderButton({ onTranscript, onError, onActiveChange }: Props) {
  const { state, elapsedMs, analyser, start, stop, cancel } = useVoiceRecorder();
  // `transcribing` is driven locally during the /api/voice/stt round-trip.
  const [transcribing, setTranscribing] = useState(false);
  const [sttError, setSttError] = useState(false);
  const busyRef = useRef(false); // guards against double-submit

  const phase: Phase = transcribing ? 'transcribing' : state === 'recording' ? 'recording' : 'idle';

  // Notify the composer so it can hide its own send button while active.
  const active = phase === 'recording' || phase === 'transcribing';
  useEffect(() => {
    onActiveChange?.(active);
  }, [active, onActiveChange]);

  const handleSend = useCallback(async () => {
    if (busyRef.current) return; // already transcribing, ignore double click
    busyRef.current = true;
    setSttError(false);
    const blob = await stop();
    if (!blob) { busyRef.current = false; return; }
    setTranscribing(true);
    try {
      const fd = new FormData();
      fd.append('audio', blob, 'voice.webm');
      const res = await fetch('/api/voice/stt', { method: 'POST', body: fd });
      if (!res.ok) {
        onError?.();
        setSttError(true);
        console.warn('[VoiceRecorderButton] STT request failed', res.status);
        return;
      }
      const { text } = await res.json();
      onTranscript(text);
    } catch (err) {
      onError?.();
      setSttError(true);
      console.warn('[VoiceRecorderButton] STT request error', err);
    } finally {
      setTranscribing(false);
      busyRef.current = false;
    }
  }, [stop, onTranscript, onError]);

  // Briefly surface an STT error, then auto-clear back to idle.
  useEffect(() => {
    if (!sttError) return;
    const id = setTimeout(() => setSttError(false), 2500);
    return () => clearTimeout(id);
  }, [sttError]);

  if (phase === 'transcribing') {
    return (
      // h-8 matches the other controls; the row's items-end anchors it to the
      // bottom edge together with them, however tall the textarea grows.
      <div className="flex items-center gap-2 shrink-0 h-8" aria-live="polite">
        <svg className="animate-spin w-3.5 h-3.5 text-blue-400 shrink-0" fill="none" viewBox="0 0 24 24" aria-hidden="true">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
        </svg>
        <span className="text-xs text-gray-400 whitespace-nowrap">Transcribing…</span>
      </div>
    );
  }

  if (phase === 'recording') {
    return (
      // Same h-8 treatment for the recording bar (bottom-anchored by the row).
      <div className="flex items-center gap-1 shrink-0 h-8">
        {/* Live waveform (or CSS-pulsing fallback when no Web Audio) */}
        <Waveform analyser={analyser} />
        {/* Elapsed time */}
        <span className="text-xs text-gray-300 tabular-nums w-8 shrink-0">{fmtMs(elapsedMs)}</span>
        {/* Cancel */}
        <button
          onClick={cancel}
          aria-label="Cancel recording"
          className="shrink-0 w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-body hover:bg-gray-700 active:scale-95 transition-all"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
        {/* Send voice */}
        <button
          onClick={handleSend}
          aria-label="Send voice message"
          className="shrink-0 w-8 h-8 rounded-lg flex items-center justify-center bg-blue-600 hover:bg-blue-500 active:scale-95 text-white transition-all"
        >
          <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
            <path d="M3.478 2.404a.75.75 0 0 0-.926.941l2.432 7.905H13.5a.75.75 0 0 1 0 1.5H4.984l-2.432 7.905a.75.75 0 0 0 .926.94 60.519 60.519 0 0 0 18.445-8.986.75.75 0 0 0 0-1.218A60.517 60.517 0 0 0 3.478 2.404Z" />
          </svg>
        </button>
      </div>
    );
  }

  // idle or error, w-8 h-8 like its siblings; the row's items-end aligns all
  return (
    <button
      onClick={start}
      aria-label="Record voice message"
      title={sttError ? 'Transcription failed: please try again' : undefined}
      className={`shrink-0 w-8 h-8 rounded-lg flex items-center justify-center active:scale-95 transition-all ${
        sttError ? 'text-red-400 hover:text-red-300 hover:bg-gray-700' : 'text-gray-400 hover:text-body hover:bg-gray-700'
      }`}
    >
      <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
        <path d="M8.25 4.5a3.75 3.75 0 1 1 7.5 0v8.25a3.75 3.75 0 1 1-7.5 0V4.5Z" />
        <path d="M6 10.5a.75.75 0 0 1 .75.75v1.5a5.25 5.25 0 1 0 10.5 0v-1.5a.75.75 0 0 1 1.5 0v1.5a6.751 6.751 0 0 1-6 6.709v2.291h3a.75.75 0 0 1 0 1.5h-7.5a.75.75 0 0 1 0-1.5h3v-2.291a6.751 6.751 0 0 1-6-6.709v-1.5A.75.75 0 0 1 6 10.5Z" />
      </svg>
    </button>
  );
}
