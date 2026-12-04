import { forwardRef, type ReactNode, type HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';
import { TIER_CLASS, type SurfaceTier } from './Surface';

const GAP_CLASS: Record<number, string> = {
  0: 'gap-0', 1: 'gap-1', 2: 'gap-2', 3: 'gap-3',
  4: 'gap-4', 5: 'gap-5', 6: 'gap-6',
};

export type StackGap = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export type StackDirection = 'col' | 'row';
export type StackAlign = 'start' | 'center' | 'end' | 'stretch';
export type StackJustify = 'start' | 'center' | 'end' | 'between';

export type StackProps = HTMLAttributes<HTMLDivElement> & {
  gap: StackGap;
  surface?: SurfaceTier;
  direction?: StackDirection;
  align?: StackAlign;
  justify?: StackJustify;
  children?: ReactNode;
};

export const Stack = forwardRef<HTMLDivElement, StackProps>(function Stack(
  { gap, surface, direction = 'col', align, justify, className, children, ...rest },
  ref,
) {
  return (
    <div
      ref={ref}
      className={cn(
        'flex',
        direction === 'col' ? 'flex-col' : 'flex-row',
        GAP_CLASS[gap],
        align && `items-${align}`,
        justify && `justify-${justify}`,
        surface !== undefined && TIER_CLASS[surface],
        surface !== undefined && 'text-body',
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
});
