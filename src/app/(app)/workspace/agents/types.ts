// What the Agents room reads (GET /api/agents -> gateway /v1/internal/agents/<user>).
//
// The room holds no authority of its own: nodes, links, counts and `first` are the
// backend's `agents` section of the live agent snapshot, with the gateway's live
// layer (online / mode / label) on terminal sessions. This file names that
// contract and reads it defensively -- it does not invent fields.
//
// Every time on the wire is Unix seconds.

export type AgentKind = 'session' | 'automation';
export type AgentState = 'work' | 'wait' | 'fail' | 'idle';

export interface AgentNode {
  id: string;
  kind: AgentKind;
  surface: string;
  name: string;
  title: string;
  /** The terminal tab's own label, when the gateway knows one. */
  label: string;
  state: AgentState;
  task: string;
  done: number;
  all: number;
  /** What a waiting node waits for from the person. */
  need: string;
  needs: number;
  /** Why a failed node failed. */
  error: string;
  project: string;
  movedAt: number;
  /** Only terminal sessions carry these two. */
  online?: boolean;
  mode?: string;
  /** Whether the person allowed the panel to write to this tab and stop it. */
  control?: boolean;
}

export interface AgentLink {
  id: string;
  from: string;
  to: string;
  about: string;
  expects: string;
  at: number;
}

export type AgentCounts = Record<AgentState, number>;

export interface AgentsRoomData {
  nodes: AgentNode[];
  links: AgentLink[];
  counts: AgentCounts;
  first: string[];
  /** The backend has not built the section for this user yet. */
  building: boolean;
  ageS: number | null;
  fresh: boolean;
}

export const STATES: AgentState[] = ['wait', 'fail', 'work', 'idle'];

export const STATE_LABEL: Record<AgentState, string> = {
  work: 'Working',
  wait: 'Waiting for you',
  fail: 'Failed',
  idle: 'Idle',
};

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

export function readRoom(raw: unknown): AgentsRoomData | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.nodes)) return null;

  const nodes: AgentNode[] = [];
  for (const item of r.nodes) {
    if (!item || typeof item !== 'object') continue;
    const n = item as Record<string, unknown>;
    const id = str(n.id);
    if (!id) continue;
    const state = (['work', 'wait', 'fail', 'idle'] as const).find((s) => s === n.state) || 'idle';
    nodes.push({
      id,
      kind: n.kind === 'automation' ? 'automation' : 'session',
      surface: str(n.surface),
      name: str(n.name) || id,
      title: str(n.title),
      label: str(n.label),
      state,
      task: str(n.task),
      done: num(n.done),
      all: num(n.all),
      need: str(n.need),
      needs: num(n.needs),
      error: str(n.error),
      project: str(n.project),
      movedAt: num(n.moved_at),
      online: typeof n.online === 'boolean' ? n.online : undefined,
      mode: str(n.mode) || undefined,
      control: typeof n.control === 'boolean' ? n.control : undefined,
    });
  }

  const ids = new Set(nodes.map((n) => n.id));
  const links: AgentLink[] = [];
  for (const item of Array.isArray(r.links) ? r.links : []) {
    if (!item || typeof item !== 'object') continue;
    const l = item as Record<string, unknown>;
    const from = str(l.from);
    const to = str(l.to);
    // A line with a missing end would hang in the air.
    if (!ids.has(from) || !ids.has(to) || from === to) continue;
    links.push({ id: str(l.id) || `${from}>${to}`, from, to, about: str(l.about), expects: str(l.expects), at: num(l.at) });
  }

  // Counted here from the nodes actually drawn: one number, one source.
  const counts: AgentCounts = { work: 0, wait: 0, fail: 0, idle: 0 };
  for (const n of nodes) counts[n.state] += 1;

  const first = (Array.isArray(r.first) ? r.first : []).filter(
    (id): id is string => typeof id === 'string' && ids.has(id),
  );

  return {
    nodes,
    links,
    counts,
    first,
    building: r.building === true,
    ageS: typeof r.age_s === 'number' ? r.age_s : null,
    fresh: r.fresh === true,
  };
}

/** The one line a card is known by: the tab's label, else its task, its title, where it runs. */
export function caption(n: AgentNode): string {
  if (n.kind === 'automation') return n.task || 'Automation';
  return n.label || n.task || n.title || 'No task';
}

export function displayName(n: AgentNode): string {
  return n.kind === 'automation' ? `Automation ${n.name}` : n.name;
}

const SURFACES: Record<string, string> = {
  terminal: 'terminal',
  'Webbee terminal': 'terminal',
  mcp: 'MCP',
  'external agent (mcp)': 'MCP',
  'web-panel': 'panel',
  panel: 'panel',
  telegram: 'Telegram',
  automation: 'automation',
};

export function where(n: AgentNode): string {
  return SURFACES[n.surface] || n.surface || n.kind;
}

export function glyph(n: AgentNode): string {
  if (n.kind === 'automation') return '⏰';
  return where(n) === 'MCP' ? '🧠' : '🐝';
}

export function ago(sec: number): string {
  if (!sec) return '';
  const d = Math.max(0, Math.floor(Date.now() / 1000 - sec));
  if (d < 60) return 'just now';
  if (d < 3600) return `${Math.floor(d / 60)}m ago`;
  if (d < 86400) return `${Math.floor(d / 3600)}h ago`;
  return `${Math.floor(d / 86400)}d ago`;
}

/** Quiet nodes older than this are off the canvas until "Show all". */
export const RECENT_S = 24 * 3600;

export function isRecent(n: AgentNode): boolean {
  return n.state !== 'idle' || Date.now() / 1000 - n.movedAt <= RECENT_S || n.online === true;
}
