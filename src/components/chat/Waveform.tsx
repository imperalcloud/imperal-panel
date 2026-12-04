'use client';
import { useEffect, useRef, useState } from 'react';

const BAR_COUNT = 12;

interface Props {
  /** Live analyser from the recorder, or null when Web Audio is unavailable. */
  analyser: AnalyserNode | null;
}

/**
 * Recording visualizer. When a live AnalyserNode is present it animates ~12
 * bars from the real frequency data via requestAnimationFrame. When `analyser`
 * is null (SSR / jsdom / unsupported browser) it renders CSS-pulsing bars so
 * the user still sees motion. All Web Audio usage is guarded.
 */
export default function Waveform({ analyser }: Props) {
  // Heights as percentages (0..100). Seeded so the fallback static markup
  // (and the first paint) already shows bars even before any rAF tick.
  const [heights, setHeights] = useState<number[]>(() =>
    Array.from({ length: BAR_COUNT }, () => 30),
  );
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!analyser) return; // fallback path → pure CSS animation, no rAF
    if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') return;

    const bins = analyser.frequencyBinCount;
    const data = new Uint8Array(bins);
    let alive = true;

    const tick = () => {
      if (!alive) return;
      try {
        analyser.getByteFrequencyData(data);
        const next: number[] = new Array(BAR_COUNT);
        const step = Math.max(1, Math.floor(bins / BAR_COUNT));
        for (let i = 0; i < BAR_COUNT; i++) {
          const v = data[Math.min(bins - 1, i * step)] / 255; // 0..1
          next[i] = Math.max(8, Math.round(v * 100));
        }
        setHeights(next);
      } catch {
        // If the analyser/context got torn down mid-render, stop quietly.
        alive = false;
        return;
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      alive = false;
      if (rafRef.current != null) window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    };
  }, [analyser]);

  const live = analyser != null;

  return (
    <div
      data-testid="voice-waveform"
      aria-hidden="true"
      className="flex items-center gap-[2px] h-5 px-0.5"
    >
      {heights.map((h, i) => (
        <span
          key={i}
          className={`w-[2px] rounded-full bg-blue-400 ${live ? '' : 'animate-voice-pulse'}`}
          style={
            live
              ? { height: `${h}%` }
              : { animationDelay: `${i * 80}ms`, height: '40%' }
          }
        />
      ))}
    </div>
  );
}
