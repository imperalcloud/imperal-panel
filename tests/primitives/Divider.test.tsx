import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { createRef } from 'react';
import { Divider } from '@/components/primitives/Divider';

describe('<Divider>', () => {
  it('horizontal by default', () => {
    const { container } = render(<Divider strength="default" />);
    expect(container.firstChild).toHaveClass('border-t');
    expect(container.firstChild).toHaveClass('w-full');
  });

  it('vertical orientation', () => {
    const { container } = render(<Divider strength="default" orientation="vertical" />);
    expect(container.firstChild).toHaveClass('border-l');
    expect(container.firstChild).toHaveClass('h-full');
  });

  it.each([
    ['subtle', 'border-hair'],
    ['default', 'border-default'],
    ['strong', 'border-strong'],
  ] as const)('strength=%s applies %s', (strength, cls) => {
    const { container } = render(<Divider strength={strength} />);
    expect(container.firstChild).toHaveClass(cls);
  });

  it('forwards ref to the underlying div', () => {
    const ref = createRef<HTMLDivElement>();
    render(<Divider strength="default" ref={ref} />);
    expect(ref.current).not.toBeNull();
  });

  it('sets role="separator"', () => {
    const { container } = render(<Divider strength="default" />);
    expect(container.firstChild).toHaveAttribute('role', 'separator');
  });

  it('sets aria-orientation to "horizontal" by default', () => {
    const { container } = render(<Divider strength="default" />);
    expect(container.firstChild).toHaveAttribute('aria-orientation', 'horizontal');
  });

  it('sets aria-orientation to "vertical" when orientation="vertical"', () => {
    const { container } = render(<Divider strength="default" orientation="vertical" />);
    expect(container.firstChild).toHaveAttribute('aria-orientation', 'vertical');
  });
});
