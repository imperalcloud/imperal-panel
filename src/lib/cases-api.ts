import { casesApiUrl } from "@/lib/endpoints";
// Server-side helpers for Sharelock Cases casesApiUrl()
const KEY: string = (() => {
  const _v = process.env.SHARELOCK_API_KEY;
  if (!_v) throw new Error('SHARELOCK_API_KEY env var is required');
  return _v;
})();
const H = () => ({ 'x-api-key': KEY, 'Content-Type': 'application/json' });

export interface ChatMessage {
  id: number;
  case_id: number;
  user_id: number;
  role: 'user' | 'assistant';
  content: string;
  status: 'sent' | 'processing' | 'done' | 'error';
  tokens_used: number | null;
  model_used: string | null;
  created_at: string;
  updated_at: string;
}

export async function getMessages(caseId: number, limit = 50): Promise<ChatMessage[]> {
  const res = await fetch(`${casesApiUrl()}/cases/${caseId}/messages?limit=${limit}`, {
    headers: H(), cache: 'no-store',
  });
  if (!res.ok) return [];
  return res.json();
}

export async function getMessage(caseId: number, msgId: number): Promise<ChatMessage | null> {
  const res = await fetch(`${casesApiUrl()}/cases/${caseId}/messages?after=${msgId - 1}&limit=10`, {
    headers: H(), cache: 'no-store',
  });
  if (!res.ok) return null;
  const msgs: ChatMessage[] = await res.json();
  return msgs.find(m => m.id === msgId) ?? null;
}

export async function postMessage(caseId: number, userId: number, content: string) {
  const res = await fetch(`${casesApiUrl()}/cases/${caseId}/messages`, {
    method: 'POST', headers: H(),
    body: JSON.stringify({ user_id: userId, content }),
  });
  if (!res.ok) throw new Error(`postMessage ${res.status}`);
  return res.json() as Promise<{ user_message_id: number; assistant_message_id: number; status: string }>;
}
