'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

// A click must LOOK like it worked before it IS finished.
//
// Every (app) route is dynamic: the layout awaits the session, so the router
// cannot hand back a new page without a server round-trip. Next fills that gap
// with the nearest loading.tsx -- but a route with no boundary of its own falls
// back to the group's, which renders an empty mount div. The result is the
// worst possible feedback: the pointer changes, the menu closes, and the screen
// stays exactly as it was. People conclude the click was lost and click again.
//
// This is the surface-wide half of the answer: a progress bar that starts on
// the CLICK, not on the response. It is deliberately not wired into any one
// link -- it listens in the capture phase for any internal anchor, so the
// sidebar, the workspace menu, a card link and a breadcrumb all behave the
// same way without each re-implementing "pending".
//
// It ends when the URL actually changes. Not on a timer, not on a guess: the
// bar is a promise that something is happening, and a promise that resolves on
// a stopwatch is a lie.

const ARM_MS = 80;    // don't flash on instant (already-cached) navigations
const DONE_MS = 240;  // fade-out, long enough to read as completion

export default function RouteProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [visible, setVisible] = useState(false);
  const [pct, setPct] = useState(0);

  const armTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const doneTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const creep = useRef<ReturnType<typeof setInterval> | null>(null);
  const startedFrom = useRef<string>('');

  const clearAll = () => {
    if (armTimer.current) clearTimeout(armTimer.current);
    if (doneTimer.current) clearTimeout(doneTimer.current);
    if (creep.current) clearInterval(creep.current);
    armTimer.current = null;
    doneTimer.current = null;
    creep.current = null;
  };

  // start: any click on an internal link, captured before React sees it
  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

      const el = (e.target as HTMLElement | null)?.closest('a');
      if (!el) return;

      const href = el.getAttribute('href') || '';
      const target = el.getAttribute('target');
      if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) return;
      if (target && target !== '_self') return;
      if (el.hasAttribute('download')) return;

      let dest: URL;
      try {
        dest = new URL(href, window.location.href);
      } catch {
        return;
      }
      if (dest.origin !== window.location.origin) return;

      const here = window.location.pathname + window.location.search;
      const there = dest.pathname + dest.search;
      if (here === there) return;

      startedFrom.current = here;
      clearAll();
      armTimer.current = setTimeout(() => {
        setVisible(true);
        setPct(12);
        creep.current = setInterval(() => {
          setPct((p) => (p >= 90 ? p : p + Math.max(0.6, (92 - p) / 14)));
        }, 120);
      }, ARM_MS);
    }

    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      clearAll();
    };
  }, []);

  // finish: the URL genuinely changed
  useEffect(() => {
    if (!startedFrom.current) return;
    const qs = searchParams?.toString();
    const now = pathname + (qs ? '?' + qs : '');
    if (now === startedFrom.current) return;

    startedFrom.current = '';
    if (armTimer.current) clearTimeout(armTimer.current);
    if (creep.current) clearInterval(creep.current);
    creep.current = null;

    setPct(100);
    doneTimer.current = setTimeout(() => {
      setVisible(false);
      setPct(0);
    }, DONE_MS);
  }, [pathname, searchParams]);

  if (!visible) return null;

  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-0.5">
      <div
        className="h-full bg-primary shadow-[0_0_8px_var(--imp-color-primary)]"
        style={{
          width: pct + '%',
          transition: pct === 100
            ? 'width 160ms ease-out, opacity 240ms ease-out 160ms'
            : 'width 220ms ease-out',
          opacity: pct === 100 ? 0 : 1,
        }}
      />
    </div>
  );
}
