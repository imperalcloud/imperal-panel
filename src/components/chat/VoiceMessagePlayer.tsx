'use client';
import { useEffect, useRef } from 'react';
import { useVoicePlayback } from '@/hooks/use-voice-playback';
import { loadVoicePrefs } from '@/lib/voice-prefs';

interface Props {
  messageId?: string;
  text: string;
  /**
   * When true, auto-play this message once if voice prefs (enabled + autoplay) are on.
   * Set only for the assistant message whose stream JUST completed this session.
   * History messages always receive autoPlay=false (or omit it) to prevent
   * cacophony on chat reload.
   */
  autoPlay?: boolean;
}

export default function VoiceMessagePlayer({ messageId, text, autoPlay = false }: Props) {
  const { voice } = loadVoicePrefs();
  const { playing, progress, speed, loading, failed, toggle, cycleSpeed } = useVoicePlayback({ messageId, text, voice });

  // Ref guard: ensures auto-play fires at most once per mount, even if the
  // component re-renders with autoPlay=true multiple times.
  const hasAutoPlayedRef = useRef(false);

  useEffect(() => {
    if (!autoPlay) return;
    if (hasAutoPlayedRef.current) return;
    const prefs = loadVoicePrefs();
    if (!prefs.enabled || !prefs.autoplay) return;
    hasAutoPlayedRef.current = true;
    toggle();
  }, [autoPlay, toggle]);

  return (
    <div className="flex items-center gap-2 mt-1.5 px-1">
      {/* Play / Pause toggle, disabled while audio is being fetched */}
      <button
        onClick={toggle}
        disabled={loading}
        aria-label={playing ? 'Pause' : 'Play'}
        title={failed ? 'Could not play this reply. Press to try again.' : undefined}
        className={`flex items-center justify-center w-7 h-7 rounded-full transition-colors shrink-0 disabled:opacity-50 disabled:cursor-not-allowed ${
          failed ? 'bg-red-900/60 hover:bg-red-800/60 text-red-300' : 'bg-gray-700 hover:bg-gray-600 text-gray-200'
        }`}
      >
        {loading ? (
          /* Spinner shown while audio is synthesizing */
          <svg
            width="12"
            height="12"
            viewBox="0 0 12 12"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            className="animate-spin"
            aria-hidden="true"
          >
            <circle cx="6" cy="6" r="4.5" strokeOpacity="0.3" />
            <path d="M6 1.5A4.5 4.5 0 0 1 10.5 6" strokeLinecap="round" />
          </svg>
        ) : playing ? (
          /* Pause icon */
          <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
            <rect x="2" y="1" width="3" height="10" rx="1" />
            <rect x="7" y="1" width="3" height="10" rx="1" />
          </svg>
        ) : (
          /* Play icon */
          <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
            <path d="M3 2l7 4-7 4V2z" />
          </svg>
        )}
      </button>

      {/* Progress bar */}
      <div className="flex-1 h-1 bg-gray-700 rounded-full overflow-hidden min-w-0">
        <div
          className="h-full bg-blue-500 transition-all duration-100"
          style={{ width: `${Math.round(progress * 100)}%` }}
        />
      </div>

      {failed && (
        <span role="alert" className="text-[11px] text-red-400 shrink-0 whitespace-nowrap">Could not play</span>
      )}

      {/* Speed pill */}
      <button
        onClick={cycleSpeed}
        className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-gray-700 hover:bg-gray-600 text-gray-300 transition-colors shrink-0 tabular-nums"
      >
        {speed}×
      </button>
    </div>
  );
}
