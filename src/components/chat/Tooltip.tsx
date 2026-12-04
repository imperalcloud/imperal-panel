'use client';
import { useState, useRef, useEffect } from 'react';

interface Props {
  text: string;
  children: React.ReactNode;
  /** Kept for API compatibility; placement is cursor-anchored (above the pointer,
   *  flips below when there's no room). */
  side?: 'right' | 'left' | 'top' | 'bottom';
  /**
   * Extra classes for the TRIGGER wrapper.
   *
   * The wrapper is `inline-flex`, which shrink-wraps its child -- correct for
   * the icon buttons this was written for, wrong for a trigger that must fill
   * its container (a `w-full` child inside a shrink-wrapped parent resolves to
   * the parent's collapsed width, not the container's). Measured: the Start
   * button came out 28px wide inside a 56px rail until this existed.
   */
  className?: string;
}

const GAP = 12;     // px between the cursor and the tooltip
const MARGIN = 8;   // min px from any viewport edge

/**
 * Cursor-anchored hover tooltip: it appears right next to the pointer (above it,
 * flipping below when there's no room) and is CLAMPED to the viewport so it can
 * never run off-screen. Long hints wrap instead of forcing an overflowing line.
 */
export default function Tooltip({ text, children, className = '' }: Props) {
  const [show, setShow] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const cursor = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const triggerRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (hideTimer.current) clearTimeout(hideTimer.current); }, []);

  // Place the tooltip near the captured cursor point, clamped inside the
  // viewport. Runs while hidden (visibility:hidden) → no visible flash.
  useEffect(() => {
    if (!show || !tipRef.current) { return; }
    const tip = tipRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const { x, y } = cursor.current;

    let top = y - tip.height - GAP;        // above the pointer
    if (top < MARGIN) top = y + GAP;       // flip below when no room above
    let left = x - tip.width / 2;          // centered on the pointer

    left = Math.max(MARGIN, Math.min(left, vw - tip.width - MARGIN));
    top = Math.max(MARGIN, Math.min(top, vh - tip.height - MARGIN));
    setPos({ top, left });
  }, [show, text]);

  const openAt = (x: number, y: number) => {
    cursor.current = { x, y };
    if (hideTimer.current) clearTimeout(hideTimer.current);
    setPos(null);
    setShow(true);
    let noHover = false;
    try { noHover = window.matchMedia('(hover: none)').matches; } catch { /* keep hover behaviour */ }
    if (noHover) hideTimer.current = setTimeout(() => setShow(false), 1400);
  };
  const close = () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    setShow(false);
  };

  return (
    <div
      ref={triggerRef}
      onMouseEnter={(e) => openAt(e.clientX, e.clientY)}
      onMouseLeave={close}
      onTouchStart={(e) => {
        const t = e.touches[0];
        if (t) openAt(t.clientX, t.clientY);
        else if (triggerRef.current) {
          const r = triggerRef.current.getBoundingClientRect();
          openAt(r.left + r.width / 2, r.top);
        }
      }}
      className={`relative inline-flex items-center ${className}`}
    >
      {children}
      {show && (
        <div
          ref={tipRef}
          className="fixed z-50 pointer-events-none"
          style={{
            top: pos ? pos.top : -9999,
            left: pos ? pos.left : -9999,
            maxWidth: 'min(20rem, calc(100vw - 16px))',
            visibility: pos ? 'visible' : 'hidden',
            animation: 'toolbar-fade-in 100ms ease-out',
          }}
        >
          <div className="px-2.5 py-1.5 bg-gray-800 border border-gray-700 rounded-lg shadow-xl shadow-black/40 break-words">
            <span className="text-xs text-gray-200 font-medium">{text}</span>
          </div>
        </div>
      )}
    </div>
  );
}
