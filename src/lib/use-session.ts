'use client';

import { useState, useEffect } from 'react';

export interface ClientSession {
  user_id: string;
  imperal_id: string;
  uid: string;
  numeric_id: number;
  email: string;
  role: string;
  display_name: string;
  tenant_id: string;
  status: string;
  attributes: Record<string, string>;
}

const CACHE_KEY = 'imperal:session';

function readCache(): ClientSession | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Client-side session hook. Reads from localStorage for instant render,
 * then validates against /api/auth/me in background.
 * Middleware already protects all (app) routes, this is for passing
 * session data to client components without a server round-trip.
 */
export function useSession(): ClientSession | null {
  const [session, setSession] = useState<ClientSession | null>(readCache);

  useEffect(() => {
    let cancelled = false;

    fetch('/api/auth/me')
      .then(r => {
        if (!r.ok) throw new Error('unauthorized');
        return r.json();
      })
      .then(data => {
        if (cancelled) return;
        const s: ClientSession = {
          user_id: data.user_id || data.imperal_id || String(data.uid),
          imperal_id: data.imperal_id || data.user_id || '',
          uid: data.uid || data.user_id || '',
          numeric_id: data.numeric_id || 0,
          email: data.email || '',
          role: data.role || 'user',
          display_name: data.display_name || data.email || '',
          tenant_id: data.tenant_id || 'default',
          status: data.status || 'active',
          attributes: data.attributes || {},
        };
        setSession(s);
        try { localStorage.setItem(CACHE_KEY, JSON.stringify(s)); } catch {}
      })
      .catch(() => {
        // API failed, keep cached session if available (middleware still protects)
      });

    return () => { cancelled = true; };
  }, []);

  return session;
}
