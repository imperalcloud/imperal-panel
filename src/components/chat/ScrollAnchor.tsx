'use client';
import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';

interface Props {
  scrollRef: React.RefObject<HTMLDivElement | null>;
  deps: any[];
}

export default function ScrollAnchor({ scrollRef, deps }: Props) {
  const [showPill, setShowPill] = useState(false);
  const isNearBottom = useRef(true);
  const bottomRef = useRef<HTMLDivElement>(null);
  const hasPinnedWithContent = useRef(false);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const onScroll = () => {
      const threshold = 100;
      const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < threshold;
      isNearBottom.current = nearBottom;
      if (nearBottom) setShowPill(false);
    };

    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [scrollRef]);

  // SCROLLFIX v2 (2026-04-21: Option A refined):
  // useLayoutEffect fires synchronously AFTER React commits the DOM but
  // BEFORE the browser paints. Setting scrollTop here is atomic, user
  // never sees the intermediate "scrolled to top" render. Smooth animation
  // (the original approach) is fragile: fires async, smooth scroll can be
  // cancelled by any concurrent layout mutation during its ~300ms run.
  //
  // We mark "pinned" ONLY when scrollHeight > clientHeight (content actually
  // overflows). This prevents the flag from flipping true on the empty
  // pre-fetch first render where scrollHeight is 0.
  //
  // ChatProvider intact, session 34 persistent-chat architecture preserved.
  useLayoutEffect(() => {
    if (hasPinnedWithContent.current) return;
    if (!isNearBottom.current) return;
    const el = scrollRef.current;
    if (!el) return;
    if (el.scrollHeight > el.clientHeight) {
      el.scrollTop = el.scrollHeight;
      hasPinnedWithContent.current = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  // Post-mount: smooth animation for incoming live messages (classic UX).
  // Skipped until first content pin succeeded, otherwise smooth fires on
  // empty list and accomplishes nothing except adding to animation queue.
  useEffect(() => {
    if (!hasPinnedWithContent.current) return;
    if (isNearBottom.current) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    } else {
      setShowPill(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    setShowPill(false);
  }, []);

  return (
    <>
      <div ref={bottomRef} />
      {showPill && (
        <div className="sticky bottom-2 flex justify-center pointer-events-none">
          <button
            onClick={scrollToBottom}
            className="pointer-events-auto bg-blue-600 text-white text-xs px-3 py-1.5 rounded-full shadow-lg hover:bg-blue-500 transition-colors"
            style={{ animation: 'pill-fade-in 200ms ease-out' }}
          >
            &darr; New message
          </button>
        </div>
      )}
    </>
  );
}
