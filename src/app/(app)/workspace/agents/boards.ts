// The person's own arrangement of the Agents room.
//
// A board is a team under one goal: the agents put on it and where each one
// stands, and the pairs among them. It says nothing about what an agent is
// doing -- that is the room's live data (types.ts). Boards are kept in the
// person's account, so they are the same on every device.

export const BOARD_COLORS = ['blue', 'violet', 'green', 'amber', 'red', 'gray'] as const;
export type BoardColor = (typeof BOARD_COLORS)[number];

// One hue per colour that reads on both themes; used for the tab dot, the
// pair render and the thread lines of a board.
export const COLOR_HEX: Record<BoardColor, string> = {
  blue: '#4f8ff7',
  violet: '#a06cf0',
  green: '#2fb574',
  amber: '#d99a1c',
  red: '#e5484d',
  gray: '#8a94a6',
};

export interface Pos {
  x: number;
  y: number;
}

export interface Pair {
  id: string;
  a: string;
  b: string;
  name: string;
  goal: string;
}

export interface Board {
  id: string;
  name: string;
  goal: string;
  color: BoardColor;
  agents: Record<string, Pos>;
  pairs: Pair[];
}

export interface BoardsDoc {
  boards: Board[];
  names: Record<string, string>;
}

export const EMPTY_DOC: BoardsDoc = { boards: [], names: {} };

// The same limits the backend enforces (backend boards validator): the form stops
// at them so a save is never refused for a reason the person could not see.
export const NAME_MAX = 80;
export const GOAL_MAX = 200;
export const BOARDS_MAX = 24;

export const CARD_W = 224;
export const CARD_H = 96;
const GAP_X = 44;
const GAP_Y = 64;
export const PAD_X = 40;
export const PAD_Y = 56;

export function readDoc(raw: unknown): BoardsDoc {
  if (!raw || typeof raw !== 'object') return EMPTY_DOC;
  const r = raw as Record<string, unknown>;
  const boards: Board[] = [];
  for (const item of Array.isArray(r.boards) ? r.boards : []) {
    if (!item || typeof item !== 'object') continue;
    const b = item as Record<string, unknown>;
    if (typeof b.id !== 'string' || typeof b.name !== 'string') continue;
    const agents: Record<string, Pos> = {};
    for (const [id, p] of Object.entries((b.agents as Record<string, unknown>) || {})) {
      const q = p as Record<string, unknown>;
      if (q && typeof q.x === 'number' && typeof q.y === 'number') agents[id] = { x: q.x, y: q.y };
    }
    const pairs: Pair[] = [];
    for (const p of Array.isArray(b.pairs) ? b.pairs : []) {
      const q = p as Record<string, unknown>;
      if (q && typeof q.id === 'string' && typeof q.a === 'string' && typeof q.b === 'string') {
        pairs.push({ id: q.id, a: q.a, b: q.b, name: String(q.name || ''), goal: String(q.goal || '') });
      }
    }
    const color = BOARD_COLORS.find((c) => c === b.color) || 'blue';
    boards.push({ id: b.id, name: b.name, goal: String(b.goal || ''), color, agents, pairs });
  }
  const names: Record<string, string> = {};
  for (const [id, n] of Object.entries((r.names as Record<string, unknown>) || {})) {
    if (typeof n === 'string' && n) names[id] = n;
  }
  return { boards, names };
}

export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}

/** The n-th free place on a board: rows of three, left to right. */
export function slot(n: number): Pos {
  return { x: PAD_X + (n % 3) * (CARD_W + GAP_X), y: PAD_Y + Math.floor(n / 3) * (CARD_H + GAP_Y) };
}

/** A place for one more agent: the first slot no card stands on. */
export function freeSlot(agents: Record<string, Pos>): Pos {
  const taken = Object.values(agents);
  for (let n = 0; n < 200; n += 1) {
    const s = slot(n);
    if (!taken.some((p) => Math.abs(p.x - s.x) < CARD_W && Math.abs(p.y - s.y) < CARD_H)) return s;
  }
  return slot(taken.length);
}

/** Places for a list of ids in slot order -- the "Tidy up" arrangement and the All agents view. */
export function arrange(ids: string[]): Record<string, Pos> {
  const out: Record<string, Pos> = {};
  ids.forEach((id, i) => {
    out[id] = slot(i);
  });
  return out;
}
