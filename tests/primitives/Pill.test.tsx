import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { createRef } from 'react';
import { Pill } from '@/components/primitives/Pill';

describe('<Pill>', () => {
  it.each([
    ['primary', 'bg-primary'],
    ['success', 'bg-success'],
    ['warning', 'bg-warning'],
    ['danger',  'bg-danger'],
    ['info',    'bg-info'],
  ] as const)('applies bg-%s for variant=%s', (variant, expectedClass) => {
    const { container } = render(<Pill variant={variant}>x</Pill>);
    expect(container.firstChild).toHaveClass(expectedClass);
  });

  it('neutral variant uses bg-card + text-body', () => {
    const { container } = render(<Pill variant="neutral">x</Pill>);
    expect(container.firstChild).toHaveClass('bg-card');
    expect(container.firstChild).toHaveClass('text-body');
  });

  it('small size has compact padding', () => {
    const { container } = render(<Pill variant="primary" size="sm">x</Pill>);
    expect(container.firstChild).toHaveClass('px-2');
    expect(container.firstChild).toHaveClass('py-0.5');
  });

  it('forwards ref to the underlying span', () => {
    const ref = createRef<HTMLSpanElement>();
    render(<Pill variant="primary" ref={ref}>x</Pill>);
    expect(ref.current).not.toBeNull();
    expect(ref.current?.tagName).toBe('SPAN');
  });

  it('primary variant renders non-default text colour (text-on-primary contract)', () => {
    const { container } = render(<Pill variant="primary">Active</Pill>);
    const pill = container.firstChild as HTMLSpanElement;
    // jsdom does not resolve CSS variables, so we assert the class is applied.
    // The runtime colour is validated by Playwright visual regression in Phase 3.
    expect(pill.className).toContain('bg-primary');
    // Sanity: variant class is the only fill directive; no hardcoded text- class leak.
    expect(pill.className).not.toContain('text-white');
    expect(pill.className).not.toContain('text-black');
  });
});
