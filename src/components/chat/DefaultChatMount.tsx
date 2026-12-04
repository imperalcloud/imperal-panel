'use client';
import { useContext, useId, useLayoutEffect, useRef } from 'react';
import { ChatMountContext } from './ChatMountContext';

export default function DefaultChatMount({ className = 'h-full w-full' }: { className?: string }) {
  const { claim, release } = useContext(ChatMountContext);
  const id = useId();
  const divRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const el = divRef.current;
    if (!el) return;
    claim(id, el, 0);
    return () => release(id);
  }, [claim, release, id]);

  return <div ref={divRef} className={className} />;
}
