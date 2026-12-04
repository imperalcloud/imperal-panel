'use client';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import ChatClient from './ChatClient';
import { ChatMountContext } from './ChatMountContext';

interface Props {
  userId: string;
  userEmail: string;
  userRole: string;
  children: ReactNode;
}

interface Claim {
  id: string;
  el: HTMLElement;
  priority: number;
}

export default function ChatProvider({ userId, userEmail, userRole, children }: Props) {
  // hostEl is the SINGLE stable portal target for ChatClient. React never
  // sees its parent change, createPortal container stays === hostEl. We
  // imperatively move hostEl around the DOM via appendChild when pages/rails
  // claim it. Since ChatClient's React tree position is unchanged, React
  // never unmounts it. State survives across every navigation.
  const [hostEl, setHostEl] = useState<HTMLElement | null>(null);
  const fallbackElRef = useRef<HTMLElement | null>(null);
  const claimsRef = useRef<Claim[]>([]);
  const [pageClaimed, setPageClaimed] = useState(false);

  const applyClaims = useCallback((currentHost: HTMLElement | null) => {
    const host = currentHost;
    const claims = claimsRef.current;
    setPageClaimed(claims.some((c) => c.priority > 0));
    if (!host) return;
    let target: HTMLElement | null = null;
    if (claims.length > 0) {
      const top = [...claims].sort((a, b) => b.priority - a.priority)[0];
      target = top.el;
    } else {
      target = fallbackElRef.current;
    }
    if (target && host.parentNode !== target) {
      target.appendChild(host);
      // A claim-move re-parents the chat host; appendChild resets the inner
      // scroll container to the top. Tell the chat to re-pin to its latest
      // message. This covers navigation between ANY pages, including xl+
      // rail<->/assistant where there is no clientHeight visibility transition
      // for the ResizeObserver to catch.
      try { window.dispatchEvent(new CustomEvent('imperal:chat-reveal')); } catch {}
    }
  }, []);

  // One-time: create hostEl + hidden fallback, attach host to fallback.
  useEffect(() => {
    const h = document.createElement('div');
    h.setAttribute('data-chat-host', '');
    h.style.cssText = 'display:flex;width:100%;height:100%;';

    const fb = document.createElement('div');
    fb.setAttribute('data-chat-hidden-fallback', '');
    fb.style.cssText =
      'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;overflow:hidden;pointer-events:none';
    document.body.appendChild(fb);
    fb.appendChild(h);

    fallbackElRef.current = fb;
    setHostEl(h);

    return () => {
      fb.remove();
      fallbackElRef.current = null;
    };
  }, []);

  // When hostEl becomes available (post-initial-mount), re-apply any mounts
  // registered by child effects that fired before hostEl existed. Otherwise
  // the host stays in the hidden fallback and chat is invisible on first load.
  useEffect(() => {
    if (!hostEl) return;
    applyClaims(hostEl);
  }, [hostEl, applyClaims]);

  const claim = useCallback(
    (id: string, el: HTMLElement, priority: number) => {
      claimsRef.current = [
        ...claimsRef.current.filter((c) => c.id !== id),
        { id, el, priority },
      ];
      applyClaims(hostEl);
    },
    [applyClaims, hostEl]
  );

  const release = useCallback(
    (id: string) => {
      claimsRef.current = claimsRef.current.filter((c) => c.id !== id);
      applyClaims(hostEl);
    },
    [applyClaims, hostEl]
  );

  const value = useMemo(() => ({ claim, release, pageClaimed }), [claim, release, pageClaimed]);

  return (
    <ChatMountContext.Provider value={value}>
      {children}
      {hostEl &&
        createPortal(
          <ChatClient userId={userId} userEmail={userEmail} userRole={userRole} />,
          hostEl
        )}
    </ChatMountContext.Provider>
  );
}
