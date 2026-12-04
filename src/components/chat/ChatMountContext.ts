'use client';
import { createContext } from 'react';

export interface ChatMountContextValue {
  /** Add or replace a claim for where the chat host element should live. */
  claim: (id: string, el: HTMLElement, priority: number) => void;
  /** Remove a claim. */
  release: (id: string) => void;
  /** True when a priority > 0 (page) claim is active. Drives rail-aside collapse. */
  pageClaimed: boolean;
}

export const ChatMountContext = createContext<ChatMountContextValue>({
  claim: () => {},
  release: () => {},
  pageClaimed: false,
});
