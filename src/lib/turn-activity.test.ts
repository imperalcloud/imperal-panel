import { describe, it, expect, beforeEach } from 'vitest';
import {
  getTurnActivity, setTurnActivity, resetTurnActivity, setTurnJournalEntry, __clearForTest,
} from './turn-activity';

const step = { call_id: 'c1', app_id: 'mail', tool: 'list', intent: 'read' as const, ok: true, duration_ms: 5 };

describe('turn-activity journal', () => {
  beforeEach(() => __clearForTest());

  it('archives a finished turn into the journal on reset', () => {
    setTurnActivity({ active: true, steps: [step], phase: 'brain' });
    resetTurnActivity();
    const s = getTurnActivity();
    expect(s.active).toBe(false);
    expect(s.steps).toHaveLength(0);
    expect(s.journal).toHaveLength(1);
    expect(s.journal[0].steps).toEqual([step]);
  });

  it('keeps at most 10 turns, newest first', () => {
    for (let i = 0; i < 12; i++) {
      setTurnActivity({ active: true, steps: [{ ...step, call_id: `c${i}` }] });
      resetTurnActivity();
    }
    const j = getTurnActivity().journal;
    expect(j).toHaveLength(10);
    expect(j[0].steps[0].call_id).toBe('c11');
  });

  it('empty turns are not archived', () => {
    setTurnActivity({ active: true, steps: [] });
    resetTurnActivity();
    expect(getTurnActivity().journal).toHaveLength(0);
  });

  it('merges external (background) entries via setTurnJournalEntry', () => {
    setTurnJournalEntry({ endedAt: 1, steps: [step], key: 'web-panel:m1' });
    setTurnJournalEntry({ endedAt: 2, steps: [step], key: 'web-panel:m1' });  // dedup by key
    expect(getTurnActivity().journal).toHaveLength(1);
  });
});
