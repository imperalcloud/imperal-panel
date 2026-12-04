'use client';

/** One next step under an answer (backend next steps, spec 2026-11-08): `n` is the number the answer gave it. */
export interface NextStep {
  n: number | null;
  label: string;
  send: string;
}

interface Props {
  steps: NextStep[];
  onPick: (text: string) => void;
  disabled: boolean;
}

/** The message's next steps: the backend's `next_steps`, else the older plain `suggestions`. */
export function stepsOf(m: { next_steps?: unknown; suggestions?: unknown }): NextStep[] {
  const raw = Array.isArray(m.next_steps) ? m.next_steps : null;
  if (raw) {
    return raw.flatMap((s) => {
      if (!s || typeof s !== 'object') return [];
      const o = s as Record<string, unknown>;
      const label = typeof o.label === 'string' ? o.label.trim() : '';
      if (!label) return [];
      const send = typeof o.send === 'string' && o.send.trim() ? o.send.trim() : label;
      const n = typeof o.n === 'number' && Number.isInteger(o.n) && o.n > 0 ? o.n : null;
      return [{ n, label, send }];
    });
  }
  const plain = Array.isArray(m.suggestions) ? m.suggestions : [];
  return plain.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    .map((s) => ({ n: null, label: s, send: s }));
}

/**
 * The answer's next steps as buttons under the latest assistant answer. Text comes from the backend already in the
 * user's language (ICNLI, no FE language map). A numbered step carries the same number as in the answer, so button
 * and step read as one; clicking sends the step's full message; the composer stays available for free text.
 */
export default function SuggestedReplies({ steps, onPick, disabled }: Props) {
  if (!steps || steps.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5 mt-2" style={{ animation: 'suggest-fade-in 220ms ease-out' }}>
      {steps.slice(0, 3).map((s, i) => (
        <button
          key={`${i}-${s.label}`}
          type="button"
          disabled={disabled}
          title={s.send !== s.label ? s.send : undefined}
          onClick={() => !disabled && onPick(s.send)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm text-gray-200 bg-gray-800/40 border border-gray-700/60
                     hover:bg-gray-700/60 hover:border-gray-600 active:scale-[0.98] transition-all
                     focus:outline-none focus:ring-2 focus:ring-blue-500/40 disabled:opacity-40 disabled:cursor-not-allowed"
          style={{ animationDelay: `${i * 40}ms` }}
        >
          {s.n !== null ? (
            <span
              data-step-badge
              aria-hidden="true"
              className="inline-flex items-center justify-center w-[18px] h-[18px] rounded-full text-[11px] font-semibold
                         bg-blue-500/15 text-blue-300 border border-blue-500/30"
            >
              {s.n}
            </span>
          ) : null}
          <span>{s.label}</span>
        </button>
      ))}
    </div>
  );
}
