'use client';
import { useEffect, useRef } from 'react';

/**
 * HiveAtmosphere, ported verbatim from the imperal.io marketing hero so the
 * auth pages share the exact same backdrop: STATIC hive-monogram comb, two
 * ambient glows, a 0.57 darkening wash + vignette, a cursor light-up glow, and
 * blue "traffic" packets riding the comb ribs via CSS offset-path.
 *
 * Panel adaptations: self-contained (no @/lib/cn, no useReducedMotion hook,
 * inline reduced-motion check), and rendered as an `absolute inset-0` layer
 * inside AuthShell (not a page-fixed -z-20 layer) so it only paints behind the
 * auth card.
 */

const HERO_ROUTES: { d: string; dur: number; delay: number }[] = [
  { d: 'M0 0 L45 45 L90 0 L135 45 L180 0 L225 45 L270 0 L315 45 L360 0', dur: 9.5, delay: 0.0 },
  { d: 'M0 90 L45 45 L90 90 L135 45 L180 90 L225 45 L270 90 L315 45 L360 90', dur: 10.5, delay: 2.4 },
  { d: 'M0 180 L45 135 L90 180 L135 135 L180 180 L225 135 L270 180 L315 135 L360 180', dur: 10, delay: 1.1 },
  { d: 'M90 360 L135 315 L180 360 L225 315 L270 360 L315 315 L360 360 L405 315 L450 360', dur: 10, delay: 3.2 },
  { d: 'M0 450 L45 405 L90 450 L135 405 L180 450 L225 405 L270 450 L315 405 L360 450', dur: 9.5, delay: 1.8 },
  { d: 'M0 630 L45 585 L90 630 L135 585 L180 630 L225 585 L270 630 L315 585 L360 630', dur: 10, delay: 4.0 },
  { d: 'M540 90 L585 45 L630 90 L675 45 L720 90 L765 45 L810 90 L855 45 L900 90', dur: 9.5, delay: 2.9 },
  { d: 'M540 270 L585 225 L630 270 L675 225 L720 270 L765 225 L810 270 L855 225 L900 270', dur: 10.5, delay: 0.7 },
  { d: 'M0 0 L720 720', dur: 12, delay: 0.5 },
  { d: 'M720 0 L0 720', dur: 12, delay: 3.6 },
  { d: 'M360 0 L1080 720', dur: 12.5, delay: 1.5 },
];

export default function HiveAtmosphere() {
  const rootRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const root = rootRef.current;
    if (!root) return;

    const onVisibility = () => {
      root.classList.toggle('atmos-paused', document.visibilityState === 'hidden');
    };
    document.addEventListener('visibilitychange', onVisibility);
    onVisibility();

    let raf = 0;
    let mx = 0, my = 0;
    const glow = glowRef.current;
    const mm = typeof window.matchMedia === 'function' ? window.matchMedia.bind(window) : null;
    const reduced = mm ? mm('(prefers-reduced-motion: reduce)').matches : false;
    const fine = mm ? mm('(pointer: fine)').matches : false;
    const onMove = (e: PointerEvent) => {
      mx = e.clientX; my = e.clientY;
      if (!raf) {
        raf = requestAnimationFrame(() => {
          raf = 0;
          if (glow) {
            glow.style.setProperty('--mx', `${mx}px`);
            glow.style.setProperty('--my', `${my}px`);
            glow.dataset.active = 'true';
          }
        });
      }
    };
    const enableGlow = !reduced && fine;
    if (enableGlow) window.addEventListener('pointermove', onMove, { passive: true });

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (enableGlow) window.removeEventListener('pointermove', onMove);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div ref={rootRef} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Two ambient light sources for depth. */}
      <div className="absolute inset-0" style={{ background: 'radial-gradient(70rem 58rem at 88% -8%, rgb(227 162 58 / .11), transparent 58%)' }} />
      <div className="absolute inset-0" style={{ background: 'radial-gradient(72rem 72rem at -8% 42%, rgb(59 130 246 / .12), transparent 58%)' }} />

      {/* Monogram canvas: STATIC. */}
      <svg className="absolute inset-0 h-full w-full" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="hive-monogram" width="60" height="60" patternUnits="userSpaceOnUse" patternTransform="scale(1.5)">
            <path d="M30 30 L0 0 M30 30 L60 0 M30 30 L0 60 M30 30 L60 60" stroke="rgb(96 165 250 / 0.22)" strokeWidth="0.85" fill="none" />
            <polygon points="39,30 34.5,37.79 25.5,37.79 21,30 25.5,22.21 34.5,22.21" fill="none" stroke="rgb(214 226 245 / 0.26)" strokeWidth="1" />
            <polygon points="34.5,30 32.25,33.897 27.75,33.897 25.5,30 27.75,26.103 32.25,26.103" fill="none" stroke="rgb(227 162 58 / 0.26)" strokeWidth="0.8" />
            <circle cx="30" cy="30" r="1.5" fill="rgb(227 162 58 / 0.55)" />
            <g fill="none" stroke="rgb(214 226 245 / 0.22)" strokeWidth="0.9">
              <polygon points="6,0 3,5.196 -3,5.196 -6,0 -3,-5.196 3,-5.196" />
              <polygon points="66,0 63,5.196 57,5.196 54,0 57,-5.196 63,-5.196" />
              <polygon points="6,60 3,65.196 -3,65.196 -6,60 -3,54.804 3,54.804" />
              <polygon points="66,60 63,65.196 57,65.196 54,60 57,54.804 63,54.804" />
            </g>
            <g fill="rgb(227 162 58 / 0.45)">
              <circle cx="0" cy="0" r="1.1" />
              <circle cx="60" cy="0" r="1.1" />
              <circle cx="0" cy="60" r="1.1" />
              <circle cx="60" cy="60" r="1.1" />
            </g>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#hive-monogram)" />
      </svg>

      {/* 0.57 darkening wash so the card + text read cleanly over the comb. */}
      <div className="absolute inset-0" style={{ background: 'rgb(0 0 0 / 0.57)' }} />
      {/* Premium vignette. */}
      <div className="absolute inset-0" style={{ background: 'radial-gradient(125% 105% at 50% 28%, transparent 60%, rgb(0 0 0 / .42))' }} />

      {/* Cursor light-up glow (translate-only). */}
      <div ref={glowRef} className="hero-glow" data-active="false" />

      {/* Blue traffic packets riding the comb ribs (CSS offset-path). */}
      <div className="hero-traffic">
        {HERO_ROUTES.map((r, i) => (
          <span
            key={i}
            className="hero-packet"
            style={{
              ['offsetPath' as string]: `path("${r.d}")`,
              ['--dur' as string]: `${r.dur}s`,
              ['--delay' as string]: `${r.delay}s`,
            }}
          />
        ))}
      </div>
    </div>
  );
}
