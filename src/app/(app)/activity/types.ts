// Sprint 4.1 (2026-04-28), per-purpose row shape (Sprint 4 backend + legacy fallback).
// All fields optional: legacy aggregation produces rows without cost_usd / provider.
export interface PerPurposeRow {
  provider?: string;
  model?: string;
  input_tokens?: number;
  output_tokens?: number;
  // total_tokens used for legacy rows where only combined total is known.
  // For Sprint-4 rows it's computed at render time from input + output.
  total_tokens?: number;
  cost_usd?: number;
  is_byollm?: boolean;
  calls?: number;
}

export interface ActionEntry {
  trace_id: string;
  chain_id?: string;
  parent_task_id?: string;
  user_id?: string;
  tenant_id?: string;
  app_id: string;
  tool_name: string;
  action_type?: string;
  intent_type?: string;
  status: 'completed' | 'failed' | 'cancelled' | 'partial_failure' | 'fabrication' | 'integrity_failure';
  message_preview?: string;
  result_preview?: string;
  duration_ms?: number;
  price?: number;
  action_price?: number;
  extension_price?: number;
  platform_fee?: number;
  tokens_used?: number;
  heartbeat_count?: number;
  worker_id?: string;
  llm_provider?: string;
  llm_model?: string;
  llm_routing_model?: string;
  llm_execution_model?: string;
  llm_navigate_model?: string;
  llm_total_tokens?: number;
  llm_steps?: Array<{purpose?: string; model?: string; input_tokens?: number; output_tokens?: number}>;
  // Sprint 4.1 (2026-04-28), per-purpose breakdown + cost + BYOLLM flag.
  llm_per_purpose?: Record<string, PerPurposeRow>;
  llm_total_cost_usd?: number;
  is_byollm_chain?: boolean;
  user_scopes?: string[];
  checked_scopes?: string[];
  error_message?: string;
  error?: string;
  created_at: string;
}

// v5-44-FU-PANEL (2026-05-26), client-side roll-up of bg-task action_ledger
// rows by chain_id, so a chain parent row (app_id='chain') displays the
// COMPLETE LLM cost / tokens / calls aggregate including every promoted
// sub-task that lands later. Closes v5-11 APLC-FU-1 deep (Phase 3 of the
// 2026-05-26 sprint dedup'd v5-11 against this follow-up).
export interface ChainAggregate {
  // Number of NON-parent rows folded into this aggregate (i.e. promoted
  // bg-task action_ledger rows). When >0, the chain row's own sync-
  // snapshot is incomplete and the aggregate should replace it.
  step_count: number;
  total_llm_cost_usd: number;
  total_llm_tokens: number;
  total_llm_calls: number;
  per_purpose: Record<string, PerPurposeRow>;
  is_byollm_chain: boolean;
}

export interface ActionsResponse {
  actions: ActionEntry[];
  total: number;
  page: number;
  per_page: number;
  stats?: { used: number; limit: number };
}

export interface Extension {
  app_id: string;
  name: string;
}

export interface AutomationRule {
  id: number;
  user_id: string;
  user_email?: string;
  prompt: string;
  status: 'active' | 'paused' | 'disabled';
  event_type?: string;
  trigger_filter?: { event_type?: string; schedule?: string; max_execution_hours?: number };
  trigger_count?: number;
  last_triggered_at?: string;
  last_triggered_local?: string;
  created_at?: string;
  business_hours_only?: boolean;
}

export interface Props {
  isAdmin?: boolean;
}
