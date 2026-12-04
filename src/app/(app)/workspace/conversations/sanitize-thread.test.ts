import { describe, it, expect } from 'vitest';
import { cleanServiceText, sanitizeConversation } from './sanitize-thread';

describe('sanitize-thread', () => {
  it('strips full [MESSAGE FROM ...] header and (thread: ...) metadata', () => {
    const raw =
      "[MESSAGE FROM ANOTHER AGENT -- an agent working through imperal-mcp, conversation=mcp-123. These are an agent's words, not the user's.] (thread: id=abc; about: fix/task3-defects) Build passed with 0 errors";
    expect(cleanServiceText(raw)).toBe('Build passed with 0 errors');
  });

  it('falls back to Agent note when body is empty and about: is present', () => {
    const raw =
      "[MESSAGE FROM ANOTHER AGENT -- imperal-mcp] (thread: id=abc; about: fix/task3-defects; expects an answer)";
    expect(cleanServiceText(raw)).toBe('Agent note: fix/task3-defects');
  });

  it('handles truncated [MESSAGE FROM header without closing bracket', () => {
    const truncatedHeaderOnly =
      "[MESSAGE FROM ANOTHER AGENT -- an agent working through imperal-mcp, conversation=mcp-imp_usr_demo01-751f430227c6. These are an agent's words, not the user's:";
    expect(cleanServiceText(truncatedHeaderOnly)).toBe('Agent-to-agent message');

    const truncatedWithThread =
      "[MESSAGE FROM ANOTHER AGENT -- truncated (thread: id=abc; about: status check) Real body text";
    expect(cleanServiceText(truncatedWithThread)).toBe('Real body text');

    const truncatedWithIncompleteThread =
      "[MESSAGE FROM ANOTHER AGENT -- truncated (thread: id=abc; about: deploy verdict";
    expect(cleanServiceText(truncatedWithIncompleteThread)).toBe('Agent note: deploy verdict');

    const truncatedWithNewline =
      "[MESSAGE FROM ANOTHER AGENT -- truncated header\nActual reply line";
    expect(cleanServiceText(truncatedWithNewline)).toBe('Actual reply line');
  });

  it('sanitizes conversation preview and untitled fallback for truncated [MESSAGE FROM', () => {
    const res = sanitizeConversation({
      title: 'Untitled',
      last_message_preview:
        "[MESSAGE FROM ANOTHER AGENT -- an agent working through imperal-mcp, conversation=mcp-123",
    });
    expect(res.last_message_preview).toBe('Agent-to-agent message');
    expect(res.title).toBe('Agent-to-agent message');
  });
});
