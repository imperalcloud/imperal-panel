import { forwardRef, type HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export type DividerStrength = 'subtle' | 'default' | 'strong';
export type DividerOrientation = 'horizontal' | 'vertical';

const STRENGTH_CLASS: Record<DividerStrength, string> = {
  subtle: 'border-hair',
  default: 'border-default',
  strong: 'border-strong',
};

export type DividerProps = HTMLAttributes<HTMLDivElement> & {
  strength: DividerStrength;
  orientation?: DividerOrientation;
};

/**
 * Divider, semantic separator.
 *
 * Horizontal: renders a `border-t w-full` div, displays correctly in
 *   any block or flex layout.
 *
 * Vertical: renders a `border-l h-full` div, **requires a height-establishing
 *   parent** (e.g. a flex row with `items-stretch` or an explicit height).
 *   In a vertical flex stack, a vertical Divider collapses to zero height.
 *
 * Always carries `role="separator"` + `aria-orientation`.
 */
export const Divider = forwardRef<HTMLDivElement, DividerProps>(function Divider(
  { strength, orientation = 'horizontal', className, ...rest },
  ref,
) {
  return (
    <div
      ref={ref}
      role="separator"
      aria-orientation={orientation}
      className={cn(
        STRENGTH_CLASS[strength],
        orientation === 'horizontal' ? 'border-t w-full' : 'border-l h-full',
        className,
      )}
      {...rest}
    />
  );
});
