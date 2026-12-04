interface Props {
  /** Size + color utilities; `stroke="currentColor"` so text color tints it. */
  className?: string;
}

/**
 * Single authoritative source for the platform-credits icon, the circle + currency
 * mark used in the System Tray balance counter. Use this everywhere credits are
 * shown (tray, per-answer charge, billing surfaces) so the glyph never diverges.
 */
export default function CreditsIcon({ className = 'w-3 h-3' }: Props) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 7v10M9 9.5h4.5a2 2 0 110 4H10a2 2 0 100 4h5" />
    </svg>
  );
}
