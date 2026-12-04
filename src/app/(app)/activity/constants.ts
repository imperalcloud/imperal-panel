// Sprint 4.1 (2026-04-28), fixed pipeline order + tint per purpose for activity table.
export const PURPOSE_ORDER = ['routing', 'execution', 'navigate', 'chain_narrative', 'judge'] as const;

export const PURPOSE_COLOR: Record<string, string> = {
  routing: 'text-purple-400',
  execution: 'text-blue-400',
  navigate: 'text-emerald-400',
  chain_narrative: 'text-amber-400',
  judge: 'text-cyan-400',
};

// Status helpers
export const STATUS_CONFIG: Record<string, { label: string; badge: string; dot: string; text: string }> = {
  completed:         { label: 'completed',    badge: 'bg-green-900/30 text-green-400 border border-green-800/40',     dot: 'bg-green-400',  text: 'text-green-400' },
  failed:            { label: 'failed',        badge: 'bg-red-900/30 text-red-400 border border-red-800/40',           dot: 'bg-red-500',    text: 'text-red-400' },
  cancelled:         { label: 'cancelled',     badge: 'bg-zinc-800 text-zinc-500 border border-zinc-700/40',           dot: 'bg-zinc-600',   text: 'text-zinc-500' },
  partial_failure:   { label: 'partial',       badge: 'bg-yellow-900/30 text-yellow-400 border border-yellow-800/40', dot: 'bg-yellow-400', text: 'text-yellow-400' },
  fabrication:       { label: 'fabrication',   badge: 'bg-orange-900/30 text-orange-400 border border-orange-800/40', dot: 'bg-orange-500', text: 'text-orange-400' },
  integrity_failure: { label: 'integrity',     badge: 'bg-amber-900/30 text-amber-400 border border-amber-800/40',    dot: 'bg-amber-500',  text: 'text-amber-400' },
};

export function getStatusConfig(status: string) {
  return STATUS_CONFIG[status] || STATUS_CONFIG['cancelled'];
}
