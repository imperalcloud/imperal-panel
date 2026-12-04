'use client';
import { useState, useRef, useEffect, useCallback } from 'react';
import MarkdownMessage from '@/components/ui/MarkdownMessage';

type AdminSection = 'dashboard' | 'management' | 'system' | 'llm';

interface Message {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  status?: string;
}

interface Props {
  section: AdminSection;
  userId: string;
  userEmail?: string;
  userRole?: string;
  onAction: () => void;
}

export default function AdminChat({ section, userId, userEmail, userRole, onAction }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Load history on mount
  useEffect(() => {
    fetch('/api/assistant/messages')
      .then(r => r.ok ? r.json() : [])
      .then((msgs: Message[]) => {
        const visible = msgs.filter((m: Message) => m.status !== 'processing' || m.content);
        setMessages(visible);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => () => { if (pollRef.current) clearInterval(pollRef.current); }, []);

  const send = useCallback(async () => {
    if (!input.trim() || sending) return;
    const text = input.trim();
    setInput('');
    setSending(true);

    // Keep focus on input so user can keep typing
    setTimeout(() => inputRef.current?.focus(), 0);

    const tempUser = -(Date.now());
    const tempAssistant = -(Date.now() + 1);
    setMessages(prev => [
      ...prev,
      { id: tempUser, role: 'user', content: text, status: 'sent' },
      { id: tempAssistant, role: 'assistant', content: '', status: 'processing' },
    ]);

    try {
      const res = await fetch('/api/assistant/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: text,
          context: {
            admin_section: section,
            user_email: userEmail,
            user_role: userRole,
          },
        }),
      });

      if (!res.ok) throw new Error(`${res.status}`);
      const { assistant_message_id: expectedId } = await res.json();

      // Poll for response, wait for THIS SPECIFIC message
      let attempts = 0;
      pollRef.current = setInterval(async () => {
        attempts++;
        if (attempts > 60) {
          clearInterval(pollRef.current!);
          pollRef.current = null;
          setMessages(prev => prev.map(m =>
            m.id === tempAssistant
              ? { ...m, content: 'Response timeout. Please try again.', status: 'error' }
              : m
          ));
          setSending(false);
          inputRef.current?.focus();
          return;
        }
        try {
          const r = await fetch('/api/assistant/messages');
          if (!r.ok) return;
          const msgs = await r.json();
          const target = msgs.find((m: any) => m.id === expectedId && m.role === 'assistant');
          if (target && target.content && target.status === 'done') {
            clearInterval(pollRef.current!);
            pollRef.current = null;
            setMessages(prev => prev.map(m =>
              m.id === tempAssistant ? { ...m, id: target.id || m.id, content: target.content, status: 'done' } : m
            ));
            setSending(false);
            inputRef.current?.focus();
            onAction(); // Trigger widget refresh
          }
        } catch { /* ignore poll errors */ }
      }, 2000);
    } catch {
      setMessages(prev => prev.map(m =>
        m.id === tempAssistant ? { ...m, content: 'Failed to send. Please try again.', status: 'error' } : m
      ));
      setSending(false);
      inputRef.current?.focus();
    }
  }, [input, sending, section, userEmail, userRole, onAction]);

  return (
    <div className="flex-1 flex flex-col min-w-0 border-r border-gray-800/50">
      {/* Header */}
      <div className="h-12 border-b border-gray-800 flex items-center px-4 flex-shrink-0">
        <span className="text-sm font-medium text-body">Admin Assistant</span>
        <span className="text-xs text-gray-600 ml-2">/ {section}</span>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {!loading && messages.length === 0 && (
          <div className="text-center py-16">
            <p className="text-subtle font-bold text-3xl mb-3">IC</p>
            <p className="text-gray-400 font-medium text-sm">Admin Assistant</p>
            <p className="text-gray-600 text-xs mt-1">Ask me anything about platform management.</p>
            <div className="mt-4 flex flex-wrap gap-2 justify-center">
              {['Show all users', 'Create a new role', 'System health', 'List extensions'].map(q => (
                <button key={q} onClick={() => setInput(q)}
                  className="px-3 py-1.5 bg-gray-800/50 border border-gray-700 rounded-lg text-xs text-gray-400 hover:text-body hover:border-gray-600 transition-colors">
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map(m => (
          <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[80%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
              m.role === 'user'
                ? 'bg-blue-600 text-white rounded-br-sm whitespace-pre-wrap'
                : m.status === 'error'
                  ? 'bg-red-950 border border-red-800/50 text-red-300 rounded-bl-sm'
                  : 'bg-gray-800 text-gray-200 rounded-bl-sm'
            }`}>
              {m.status === 'processing' ? (
                <span className="inline-flex items-center gap-2 text-gray-400 py-0.5">
                  <span className="text-xs">Thinking</span>
                  <span className="inline-flex gap-0.5">
                    {[0, 150, 300].map(d => (
                      <span key={d} className="w-1 h-1 bg-blue-400 rounded-full animate-bounce" style={{ animationDelay: `${d}ms` }} />
                    ))}
                  </span>
                </span>
              ) : (
                m.role === "assistant" ? <MarkdownMessage content={m.content} /> : <div className="whitespace-pre-wrap">{m.content}</div>
              )}
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="border-t border-gray-800 px-4 py-3 flex-shrink-0">
        <div className="flex gap-2 items-end">
          <textarea
 ref={inputRef}
 value={input}
 onChange={e => setInput(e.target.value)}
 onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
 placeholder={`Ask about ${section}... (Enter to send)`}
 rows={1}
 className="field-chrome flex-1 px-4 py-2.5 border rounded-xl text-sm text-body focus:border-blue-500 focus:outline-none resize-none"
 style={{ maxHeight: '120px', overflowY: 'auto' }}
 />
          <button onClick={send} disabled={sending || !input.trim()}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:bg-blue-600/50 disabled:cursor-not-allowed rounded-xl text-sm font-medium transition-all flex-shrink-0 min-w-[72px] flex items-center justify-center">
            {sending ? (
              <svg className="animate-spin h-4 w-4 text-body" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
            ) : 'Send'}
          </button>
        </div>
      </div>
    </div>
  );
}
