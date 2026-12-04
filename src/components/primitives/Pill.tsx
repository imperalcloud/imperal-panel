import { forwardRef, type ReactNode, type HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export type PillVariant = 'primary' | 'accent' | 'success' | 'warning' | 'danger' | 'info' | 'neutral';
export type PillSize = 'sm' | 'md';

/**
 * Semantic bg utility maps for Pill variants. Text colour is NOT set here
 * explicitly, it is bundled inside the `bg-primary`, `bg-accent`, etc.
 * utility declarations in `src/styles/semantic-utilities.css`, which pair
 * background-color with `color: var(--imp-color-text-on-primary)` (or, for
 * warning, `var(--imp-color-text)`, yellow-on-dark-text is AA-compliant).
 *
 * Changing this contract means updating BOTH this component AND the CSS.
 * The canary test in Pill.test.tsx asserts computed colour is non-default.
 */
const VARIANT_CLASS: Record<PillVariant, string> = {
  primary: 'bg-primary',
  accent:  'bg-accent',
  success: 'bg-success',
  warning: 'bg-warning',
  danger:  'bg-danger',
  info:    'bg-info',
  neutral: 'bg-card text-body',
};

const SIZE_CLASS: Record<PillSize, string> = {
  sm: 'px-2 py-0.5 text-xs',
  md: 'px-3 py-1 text-sm',
};

export type PillProps = HTMLAttributes<HTMLSpanElement> & {
  variant: PillVariant;
  size?: PillSize;
  children?: ReactNode;
};

export const Pill = forwardRef<HTMLSpanElement, PillProps>(function Pill(
  { variant, size = 'md', className, children, ...rest },
  ref,
) {
  return (
    <span
      ref={ref}
      className={cn('inline-flex items-center rounded-full font-medium', VARIANT_CLASS[variant], SIZE_CLASS[size], className)}
      {...rest}
    >
      {children}
    </span>
  );
});
