import type { ActionEntry } from './types';

// ─── D. Parse llm_steps (may arrive as JSON string) ───
export function parseLlmSteps(actions: ActionEntry[]): ActionEntry[] {
  return actions.map(a => ({
    ...a,
    // Charged token cost: the API/DB column is `action_price` (+ platform_fee +
    // extension_price), but the action list column renders `action.price`, which
    // was never mapped → every row showed 'FREE'. Map it here so the charged
    // cost is visible in the list and matches the wallet deduction + the Billing
    // extension to the last unit (single source: action_ledger.action_price ==
    // wallet check_and_deduct == token_ledger).
    price: (a.action_price != null || a.platform_fee != null || a.extension_price != null)
      ? (((a.action_price || 0) + (a.platform_fee || 0) + (a.extension_price || 0)) || undefined)
      : a.price,
    llm_steps: Array.isArray(a.llm_steps) ? a.llm_steps
      : typeof a.llm_steps === 'string'
        ? (() => { try { return JSON.parse(a.llm_steps as any); } catch { return []; } })()
        : [],
    // Sprint 4.1 (2026-04-28), try-parse llm_per_purpose if it arrives stringified.
    llm_per_purpose: typeof a.llm_per_purpose === 'string'
      ? (() => { try { return JSON.parse(a.llm_per_purpose as any); } catch { return {}; } })()
      : (a.llm_per_purpose || undefined),
  }));
}
