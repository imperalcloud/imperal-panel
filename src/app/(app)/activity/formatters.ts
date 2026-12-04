import type { ActionEntry, ChainAggregate, PerPurposeRow } from './types';

export function appName(id: string): string {
  const m: Record<string, string> = {
    mail: 'Mail Client', notes: 'Notes', admin: 'Admin',
    'sharelock-v2': 'Sharelock', '__system__': 'System',
    automations: 'Agents',
  };
  return m[id] || id;
}

export function formatDuration(ms?: number): string {
  if (ms == null) return '-';
  return ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`;
}

export function formatPrice(p?: number): string {
  if (p == null || p === 0) return 'FREE';
  return `$${p.toFixed(4)}`;
}

export function prettyModel(raw: string): string {
  const map: Record<string, string> = {
    'claude-haiku-4-5-20251001': 'Haiku 4.5',
    'claude-sonnet-4-20250514': 'Sonnet 4',
    'claude-opus-4-20250514': 'Opus 4',
    'gpt-4.1': 'GPT-4.1', 'gpt-4.1-mini': 'GPT-4.1 Mini', 'gpt-4.1-nano': 'GPT-4.1 Nano',
    'gpt-4o': 'GPT-4o', 'gpt-4o-mini': 'GPT-4o Mini',
    'gemini-2.5-pro': 'Gemini 2.5 Pro', 'gemini-2.5-flash': 'Gemini 2.5 Flash',
  };
  return map[raw] || raw.replace('claude-', '').replace(/-\d{8}$/, '').replace('gpt-', 'GPT-');
}

// Sprint 4.1 (2026-04-28), format USD cost for activity table cells.
// undefined → '—' (legacy/no-data); 0 + byollm → BYOLLM badge; otherwise $X.XXXX.
export function formatCost(usd: number | undefined, isByollm: boolean): string {
  if (usd === undefined) return '—';
  if (usd === 0 && isByollm) return '$0.00 (BYOLLM)';
  return `$${usd.toFixed(4)}`;
}

// Sprint 4.1 (2026-04-28), aggregate legacy llm_steps[] into per-purpose dict
// for pre-Sprint-4 action rows (where backend llm_per_purpose is null).
// cost_usd intentionally undefined: legacy data has no cost compute history.
export function aggregateLegacySteps(
  steps: ActionEntry['llm_steps']
): Record<string, PerPurposeRow> {
  const out: Record<string, PerPurposeRow> = {};
  for (const s of steps || []) {
    const p = s.purpose || 'execution';
    if (!out[p]) {
      out[p] = {
        provider: '',
        model: s.model || '',
        input_tokens: 0,
        output_tokens: 0,
        cost_usd: undefined,
        is_byollm: false,
        calls: 0,
      };
    }
    out[p].input_tokens = (out[p].input_tokens || 0) + (s.input_tokens || 0);
    out[p].output_tokens = (out[p].output_tokens || 0) + (s.output_tokens || 0);
    out[p].calls = (out[p].calls || 0) + 1;
  }
  return out;
}

// v5-44-FU-PANEL (2026-05-26): Panel-side roll-up of bg-task action_ledger
// rows by chain_id, so a chain parent row (app_id='chain') can display the
// COMPLETE LLM aggregate including every promoted sub-task that landed
// later. Backend chain_renderer fires synchronously at promotion time and
// only captures the sync snapshot of _call_log (planner + classifier);
// bg-task LLM calls land in their own action_ledger rows with chain_id
// forward-linked (v5-44 ARCH-CHAIN-ROW-PROMOTED-COMPLETENESS, 2026-05-14).
// Federal: closes v5-11 APLC-FU-1 deep -- the "race" is solved at the
// render layer, NOT by blocking chain_renderer on bg completion (which
// would defeat promotion entirely).
export function aggregateByChainId(actions: ActionEntry[]): Map<string, ChainAggregate> {
  const m = new Map<string, ChainAggregate>();
  for (const a of actions) {
    if (!a.chain_id) continue;
    let agg = m.get(a.chain_id);
    if (!agg) {
      agg = {
        step_count: 0,
        total_llm_cost_usd: 0,
        total_llm_tokens: 0,
        total_llm_calls: 0,
        per_purpose: {},
        is_byollm_chain: false,
      };
      m.set(a.chain_id, agg);
    }
    // Count NON-parent rows so the UI knows when the aggregate is
    // strictly richer than the chain row's own sync-snapshot.
    if (a.app_id !== 'chain') agg.step_count += 1;

    agg.total_llm_cost_usd += a.llm_total_cost_usd || 0;
    agg.total_llm_tokens += a.llm_total_tokens || 0;
    if (a.is_byollm_chain) agg.is_byollm_chain = true;

    const pp = a.llm_per_purpose;
    if (pp) {
      for (const [purpose, row] of Object.entries(pp)) {
        let dst = agg.per_purpose[purpose];
        if (!dst) {
          dst = {
            provider: row.provider || '',
            model: row.model || '',
            input_tokens: 0,
            output_tokens: 0,
            cost_usd: 0,
            is_byollm: false,
            calls: 0,
          };
          agg.per_purpose[purpose] = dst;
        }
        dst.input_tokens = (dst.input_tokens || 0) + (row.input_tokens || 0);
        dst.output_tokens = (dst.output_tokens || 0) + (row.output_tokens || 0);
        dst.cost_usd = (dst.cost_usd || 0) + (row.cost_usd || 0);
        dst.calls = (dst.calls || 0) + (row.calls || 0);
        if (row.is_byollm) dst.is_byollm = true;
        agg.total_llm_calls += row.calls || 0;
        // Prefer a non-empty model/provider name if dst was initialised
        // from an empty-string row.
        if (!dst.model && row.model) dst.model = row.model;
        if (!dst.provider && row.provider) dst.provider = row.provider;
      }
    }
  }
  return m;
}
