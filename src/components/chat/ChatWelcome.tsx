'use client';
import AssistantAvatar from '@/components/AssistantAvatar';

// Onboarding shown in the empty hub chat, what this is, how to add powers,
// how to start. Vertically stacked points; the assistant name is dynamic.
const STEPS = [
  {
    icon: '🗣',
    title: 'Talk, not click',
    body: 'Tell me what you want in plain words: I act on your cloud, not just chat about it.',
  },
  {
    icon: '🧩',
    title: 'Add apps',
    body: 'Install apps from the Marketplace to give me new powers, mail, tasks, notes, and more.',
  },
  {
    icon: '✨',
    title: 'Get started',
    body: 'Ask me anything below, or tap a suggestion.',
  },
];

const SUGGESTIONS = ['What can you do?', 'What apps should I add?'];

interface Props {
  name: string;
  avatar?: string;
  /** Sends the picked example prompt as a user message immediately. */
  onSuggestion: (text: string) => void;
}

export default function ChatWelcome({ name, avatar, onSuggestion }: Props) {
  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <div className="text-center">
        <div className="mx-auto mb-3 inline-block">
          <AssistantAvatar src={avatar} name={name} size={56} border />
        </div>
        <h2 className="text-lg font-semibold text-gray-100">Welcome to Imperal Cloud</h2>
        <p className="mt-1 text-sm text-gray-400">
          the ICNLI AI Cloud OS: I&apos;m {name}, your agent.
        </p>
      </div>

      <div className="mt-6 flex flex-col gap-2.5">
        {STEPS.map((s) => (
          <div
            key={s.title}
            className="flex items-start gap-3 rounded-xl border border-gray-800 bg-gray-900/40 p-3.5 text-left"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gray-800/60 text-lg leading-none">
              {s.icon}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-medium text-gray-200">{s.title}</div>
              <p className="mt-0.5 text-xs leading-relaxed text-gray-500">{s.body}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-5 flex flex-col items-center gap-3">
        <a
          href="/marketplace"
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-500"
        >
          Browse Marketplace <span aria-hidden>→</span>
        </a>
        <div className="flex flex-wrap items-center justify-center gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onSuggestion(s)}
              className="rounded-full border border-gray-700 px-3 py-1 text-xs text-gray-300 transition-colors hover:border-blue-500 hover:text-body"
            >
              {s}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
