// English-only structural fallback label for a tool step. NOT a per-language
// map, language-bearing prose (suggestions, the answer) comes from the backend.
// Tool identifiers (app_id / tool) are language-neutral, so we display them
// verbatim, humanized. See localized step labels in the protocol spec.
import type { ToolCallView } from '@/hooks/use-chat-stream';

export function stepLabel(step: ToolCallView): string {
  let t = step.tool || '';
  t = t.replace(/^tool_/, '').replace(/_chat$/, '');
  if (step.app_id && t.startsWith(step.app_id + '_')) t = t.slice(step.app_id.length + 1);
  const human = t.replace(/_/g, ' ').trim();
  if (step.app_id && human) return `${step.app_id} · ${human}`;
  return human || step.app_id || 'working';
}
