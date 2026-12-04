import { forwardRef, type ElementType, type ReactNode, type HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export type SurfaceTier = 0 | 1 | 2 | 3;

export const TIER_CLASS: Record<SurfaceTier, string> = {
  0: 'bg-app',
  1: 'bg-panel',
  2: 'bg-card',
  3: 'bg-raised',
};

export type SurfaceProps = HTMLAttributes<HTMLElement> & {
  tier: SurfaceTier;
  raised?: boolean;
  bordered?: boolean;
  as?: ElementType;
  children?: ReactNode;
};

/**
 * Surface, composite background + (optional) border + (optional) shadow.
 *
 * Text-colour defaults to the ambient `--imp-color-text`. Override via
 * an inner element carrying a semantic text utility (`text-muted`, etc.).
 *
 * Usage:
 *   <Surface tier={0}>App shell background</Surface>
 *   <Surface tier={1} bordered>Panel with hairline border</Surface>
 *   <Surface tier={2} raised as="section">Raised card</Surface>
 */
export const Surface = forwardRef<HTMLElement, SurfaceProps>(function Surface(
  { tier, raised, bordered, as: As = 'div', className, children, ...rest },
  ref,
) {
  return (
    <As
      ref={ref}
      className={cn(
        TIER_CLASS[tier],
        'text-body',
        bordered && 'border border-hair',
        raised && 'shadow-md',
        className,
      )}
      {...rest}
    >
      {children}
    </As>
  );
});
