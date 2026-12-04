// The workspace registry.
//
// A workspace is a PLACE you work in, not a page you visit -- which is why
// they all live under /workspace/* and are reached through one menu instead
// of competing for room in the top bar. Adding the next one is a single
// entry here; the nav, the active-state highlighting and the mobile menu
// all read from this list and need no edit.
//
// `status: 'soon'` is deliberate and honest: it shows what the room is for
// without pretending the link works. A menu item that navigates to a 404 is
// worse than one that says "not yet".

export type WorkspaceStatus = 'live' | 'soon';

export interface WorkspaceEntry {
  id: string;
  label: string;
  href: string;
  /** One line, shown under the label. Says what the place is FOR. */
  blurb: string;
  status: WorkspaceStatus;
  /** Admin-only workspaces are hidden entirely from everyone else. */
  adminOnly?: boolean;
  /** Heroicons-style 24px outline path, drawn at 16px in the menu. */
  icon: string;
}

export const WORKSPACES: WorkspaceEntry[] = [
  {
    id: 'agents',
    label: 'Agents',
    href: '/workspace/agents',
    blurb: 'Who is working, on what, and what waits on you',
    status: 'live',
    icon: 'M12 2l8.66 5v10L12 22l-8.66-5V7L12 2zm0 6.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7z',
  },
  {
    id: 'conversations',
    label: 'Conversations Room',
    href: '/workspace/conversations',
    blurb: 'Every conversation, on every surface',
    status: 'live',
    icon: 'M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.86 9.86 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z',
  },
  {
    id: 'ops',
    label: 'Ops',
    href: '/workspace/ops',
    blurb: 'Runs, deploys and what broke',
    status: 'live',
    icon: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z',
  },
];

/** Which workspace the current path is inside, if any. */
export function activeWorkspace(pathname: string): WorkspaceEntry | null {
  return WORKSPACES.find((w) => pathname.startsWith(w.href)) || null;
}

/** The entries this user may see. */
export function visibleWorkspaces(isAdmin: boolean): WorkspaceEntry[] {
  return WORKSPACES.filter((w) => !w.adminOnly || isAdmin);
}
