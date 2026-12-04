/**
 * Cleans internal service prefixes from conversation titles and previews
 * before rendering them in the Conversations Room UI or returning from /api/conversations.
 */

function stripBalancedBracketsAtStart(input: string): string {
  const s = input.trimStart();
  if (!s.startsWith('[')) return s;
  const closeIdx = s.indexOf(']');
  if (closeIdx === -1) return s;
  return s.slice(closeIdx + 1).trim();
}

function extractAgentMessagePreview(raw: string): string {
  // Format: [MESSAGE FROM ANOTHER AGENT -- <who>. ...] (thread: id=...; about: <topic>; ...) <body>
  let rest = raw.trim();
  const bracketEnd = rest.indexOf(']');

  if (bracketEnd !== -1) {
    rest = rest.slice(bracketEnd + 1).trim();
  } else {
    // Gateway may truncate previews before the closing ']'.
    const threadIdx = rest.toLowerCase().indexOf('(thread:');
    if (threadIdx !== -1) {
      rest = rest.slice(threadIdx).trim();
    } else {
      const nlIdx = rest.indexOf('\n');
      rest = nlIdx !== -1 ? rest.slice(nlIdx + 1).trim() : '';
    }
  }

  let aboutTopic = '';
  if (rest.toLowerCase().startsWith('(thread:')) {
    const parenEnd = rest.indexOf(')');
    if (parenEnd !== -1) {
      const meta = rest.slice(1, parenEnd);
      const aboutMatch = meta.match(/about:\s*([^;)]+)/i);
      if (aboutMatch?.[1]) {
        aboutTopic = aboutMatch[1].trim();
      }
      rest = rest.slice(parenEnd + 1).trim();
    } else {
      // Truncated before closing ')' of (thread: ...
      const aboutMatch = rest.match(/about:\s*([^;\n)]+)/i);
      if (aboutMatch?.[1]) {
        aboutTopic = aboutMatch[1].trim();
      }
      rest = '';
    }
  }

  if (rest) return rest;
  if (aboutTopic) return `Agent note: ${aboutTopic}`;
  return 'Agent-to-agent message';
}

export function cleanServiceText(raw?: string | null, fallback = ''): string {
  if (!raw || typeof raw !== 'string') return fallback;
  let text = raw.replace(/\r\n/g, '\n').trim();
  if (!text) return fallback;

  // Strip leading context tags like [Active local folder: ...] line by line (up to 3 leading lines)
  for (let i = 0; i < 3; i++) {
    const trimmed = text.trimStart();
    if (trimmed.startsWith('[Active local folder:') || trimmed.startsWith('[CURRENT SURFACE:') || trimmed.startsWith('[CONTEXT')) {
      const nl = trimmed.indexOf('\n');
      if (nl !== -1) {
        text = trimmed.slice(nl + 1).trim();
        continue;
      }
      const stripped = stripBalancedBracketsAtStart(trimmed);
      text = stripped;
      continue;
    }
    break;
  }

  const lower = text.toLowerCase();

  if (lower.startsWith('[message from')) {
    return extractAgentMessagePreview(text);
  }

  if (lower.startsWith('[tool_result]') || lower.startsWith('[tool_result ') || lower.startsWith('[tool_call') || lower.startsWith('[tool_use')) {
    const afterTag = stripBalancedBracketsAtStart(text);
    const cleanedLine = afterTag
      .replace(/^(PASS|FAIL)\s*\([^)]*\):\s*/i, '')
      .replace(/^\[(?:OK|FAILED)[^\]]*\]\s*/i, '')
      .trim();
    if (!cleanedLine || cleanedLine.startsWith('"""') || cleanedLine.startsWith('{')) {
      return lower.includes('fail') ? 'Tool step failed' : 'Tool output';
    }
    return cleanedLine;
  }

  if (lower.startsWith('[llm provider failure')) {
    const afterTag = stripBalancedBracketsAtStart(text).replace(/^:\s*/, '').trim();
    return afterTag ? `Model request error: ${afterTag}` : 'Model request error';
  }

  if (text.startsWith('[')) {
    const knownServicePrefixes = [
      '[tool_',
      '[system',
      '[inter-agent',
      '[auto-resume',
      '[cron',
      '[heartbeat',
      '[debug',
    ];
    if (knownServicePrefixes.some((p) => lower.startsWith(p))) {
      const after = stripBalancedBracketsAtStart(text).replace(/^:\s*/, '').trim();
      return after || fallback;
    }
  }

  return text;
}

export function sanitizeConversation<T extends { title?: string; last_message_preview?: string }>(conv: T): T {
  const cleanPreview = cleanServiceText(conv.last_message_preview, '');
  let cleanTitle = cleanServiceText(conv.title, '');

  if (!cleanTitle || cleanTitle.toLowerCase() === 'untitled') {
    if (cleanPreview && !cleanPreview.startsWith('Model request error')) {
      cleanTitle = cleanPreview.length > 56 ? `${cleanPreview.slice(0, 55).trimEnd()}…` : cleanPreview;
    } else {
      cleanTitle = conv.title || 'Untitled';
    }
  }

  return {
    ...conv,
    title: cleanTitle,
    last_message_preview: cleanPreview || undefined,
  };
}
