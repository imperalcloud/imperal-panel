import { describe, it, expect } from 'vitest';
import { stepLabel } from './step-label';

describe('stepLabel (English-only structural fallback)', () => {
  it('humanizes app + tool identifiers', () => {
    expect(stepLabel({ call_id: 'c', app_id: 'mail', tool: 'search_messages', intent: 'read' }))
      .toBe('mail · search messages');
  });
  it('strips tool_ prefix and app_id prefix', () => {
    expect(stepLabel({ call_id: 'c', app_id: 'notes', tool: 'tool_notes_create', intent: 'write' }))
      .toBe('notes · create');
  });
  it('falls back to app_id or "working" when tool is empty', () => {
    expect(stepLabel({ call_id: 'c', app_id: 'mail', tool: '', intent: 'read' })).toBe('mail');
    expect(stepLabel({ call_id: 'c', app_id: '', tool: '', intent: 'read' })).toBe('working');
  });
});
