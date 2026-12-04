import { describe, it, expect } from 'vitest';
import { formatCost, aggregateLegacySteps, aggregateByChainId } from './formatters';
import type { ActionEntry } from './types';

describe('formatCost', () => {
  it('returns em-dash for undefined cost (legacy data)', () => {
    expect(formatCost(undefined, false)).toBe('—');
  });

  it('returns BYOLLM badge for zero cost when is_byollm=true', () => {
    expect(formatCost(0, true)).toBe('$0.00 (BYOLLM)');
  });

  it('returns formatted USD for normal cost', () => {
    expect(formatCost(0.01234, false)).toBe('$0.0123');
  });

  it('returns $0.0000 for real zero cost (not BYOLLM)', () => {
    expect(formatCost(0, false)).toBe('$0.0000');
  });
});

describe('aggregateLegacySteps', () => {
  it('returns empty object for undefined input', () => {
    expect(aggregateLegacySteps(undefined as any)).toEqual({});
  });

  it('returns empty object for empty array', () => {
    expect(aggregateLegacySteps([])).toEqual({});
  });

  it('aggregates one step into one row', () => {
    const result = aggregateLegacySteps([
      { purpose: 'execution', model: 'gpt-4.1', input_tokens: 100, output_tokens: 50 },
    ]);
    expect(result).toEqual({
      execution: {
        provider: '',
        model: 'gpt-4.1',
        input_tokens: 100,
        output_tokens: 50,
        cost_usd: undefined,
        is_byollm: false,
        calls: 1,
      },
    });
  });

  it('sums multiple steps with same purpose', () => {
    const result = aggregateLegacySteps([
      { purpose: 'execution', model: 'gpt-4.1', input_tokens: 100, output_tokens: 50 },
      { purpose: 'execution', model: 'gpt-4.1', input_tokens: 200, output_tokens: 75 },
      { purpose: 'execution', model: 'gpt-4.1', input_tokens: 50,  output_tokens: 25 },
    ]);
    expect(result.execution.input_tokens).toBe(350);
    expect(result.execution.output_tokens).toBe(150);
    expect(result.execution.calls).toBe(3);
  });

  it('groups steps by purpose', () => {
    const result = aggregateLegacySteps([
      { purpose: 'routing',   model: 'haiku',  input_tokens: 100, output_tokens: 10 },
      { purpose: 'execution', model: 'sonnet', input_tokens: 500, output_tokens: 200 },
    ]);
    expect(Object.keys(result).sort()).toEqual(['execution', 'routing']);
    expect(result.routing.input_tokens).toBe(100);
    expect(result.execution.input_tokens).toBe(500);
  });

  it('defaults missing purpose to "execution"', () => {
    const result = aggregateLegacySteps([
      { model: 'gpt-4.1', input_tokens: 100, output_tokens: 50 },
    ] as any);
    expect(result.execution).toBeDefined();
    expect(result.execution.input_tokens).toBe(100);
  });
});

// v5-44-FU-PANEL (2026-05-26)
describe('aggregateByChainId', () => {
  const mk = (overrides: Partial<ActionEntry>): ActionEntry => ({
    trace_id: 't' + Math.random().toString(36).slice(2, 8),
    app_id: 'notes',
    tool_name: 'create_note',
    status: 'completed',
    created_at: '2026-05-26T19:00:00Z',
    ...overrides,
  });

  it('returns empty map when no actions carry chain_id', () => {
    const m = aggregateByChainId([
      mk({ chain_id: undefined }),
      mk({ chain_id: undefined }),
    ]);
    expect(m.size).toBe(0);
  });

  it('groups by chain_id and sums totals', () => {
    const m = aggregateByChainId([
      mk({ chain_id: 'C1', app_id: 'chain', tool_name: 'execute_hub_turn',
           llm_total_cost_usd: 0.01, llm_total_tokens: 1000 }),
      mk({ chain_id: 'C1', app_id: 'notes', llm_total_cost_usd: 0.02, llm_total_tokens: 500 }),
      mk({ chain_id: 'C1', app_id: 'mail',  llm_total_cost_usd: 0.03, llm_total_tokens: 700 }),
      mk({ chain_id: 'C2', llm_total_cost_usd: 0.05, llm_total_tokens: 100 }),
    ]);
    expect(m.size).toBe(2);
    const c1 = m.get('C1')!;
    expect(c1.total_llm_cost_usd).toBeCloseTo(0.06, 6);
    expect(c1.total_llm_tokens).toBe(2200);
    // step_count counts NON-parent rows (notes + mail = 2)
    expect(c1.step_count).toBe(2);
  });

  it('merges per_purpose across rows summing tokens/cost/calls', () => {
    const m = aggregateByChainId([
      mk({ chain_id: 'C1', app_id: 'chain', tool_name: 'execute_hub_turn',
           llm_per_purpose: {
             classifier: { provider: 'anthropic', model: 'haiku',
                           input_tokens: 100, output_tokens: 20, cost_usd: 0.001,
                           is_byollm: false, calls: 1 },
           } }),
      mk({ chain_id: 'C1', app_id: 'notes',
           llm_per_purpose: {
             execution: { provider: 'anthropic', model: 'sonnet',
                          input_tokens: 500, output_tokens: 200, cost_usd: 0.01,
                          is_byollm: false, calls: 2 },
           } }),
      mk({ chain_id: 'C1', app_id: 'mail',
           llm_per_purpose: {
             execution: { provider: 'anthropic', model: 'sonnet',
                          input_tokens: 300, output_tokens: 150, cost_usd: 0.008,
                          is_byollm: false, calls: 1 },
           } }),
    ]);
    const c1 = m.get('C1')!;
    expect(Object.keys(c1.per_purpose).sort()).toEqual(['classifier', 'execution']);
    expect(c1.per_purpose.classifier.input_tokens).toBe(100);
    expect(c1.per_purpose.classifier.calls).toBe(1);
    expect(c1.per_purpose.execution.input_tokens).toBe(800);
    expect(c1.per_purpose.execution.output_tokens).toBe(350);
    expect(c1.per_purpose.execution.calls).toBe(3);
    expect(c1.per_purpose.execution.cost_usd).toBeCloseTo(0.018, 6);
    expect(c1.total_llm_calls).toBe(4);
  });

  it('OR-reduces is_byollm_chain across rows', () => {
    const m = aggregateByChainId([
      mk({ chain_id: 'C1', app_id: 'chain', is_byollm_chain: false }),
      mk({ chain_id: 'C1', app_id: 'notes', is_byollm_chain: false }),
      mk({ chain_id: 'C1', app_id: 'mail',  is_byollm_chain: true }),
    ]);
    expect(m.get('C1')!.is_byollm_chain).toBe(true);
  });

  it('handles a chain row with no sub-rows yet (step_count=0)', () => {
    const m = aggregateByChainId([
      mk({ chain_id: 'C1', app_id: 'chain', tool_name: 'execute_hub_turn',
           llm_total_cost_usd: 0.01 }),
    ]);
    expect(m.get('C1')!.step_count).toBe(0);
    expect(m.get('C1')!.total_llm_cost_usd).toBeCloseTo(0.01, 6);
  });

  it('prefers non-empty model/provider when merging per_purpose', () => {
    const m = aggregateByChainId([
      mk({ chain_id: 'C1',
           llm_per_purpose: {
             execution: { provider: '', model: '', input_tokens: 0, output_tokens: 0,
                          cost_usd: 0, is_byollm: false, calls: 0 },
           } }),
      mk({ chain_id: 'C1',
           llm_per_purpose: {
             execution: { provider: 'anthropic', model: 'sonnet',
                          input_tokens: 10, output_tokens: 5, cost_usd: 0.001,
                          is_byollm: false, calls: 1 },
           } }),
    ]);
    const exec = m.get('C1')!.per_purpose.execution;
    expect(exec.provider).toBe('anthropic');
    expect(exec.model).toBe('sonnet');
  });
});
