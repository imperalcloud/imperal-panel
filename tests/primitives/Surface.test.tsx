import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { createRef } from 'react';
import { Surface } from '@/components/primitives/Surface';

describe('<Surface>', () => {
  it('applies tier-0 class when tier prop is 0', () => {
    const { container } = render(<Surface tier={0}>x</Surface>);
    expect(container.firstChild).toHaveClass('bg-app');
  });

  it('applies tier-2 class when tier prop is 2', () => {
    const { container } = render(<Surface tier={2}>x</Surface>);
    expect(container.firstChild).toHaveClass('bg-card');
  });

  it('adds border-hair when bordered is true', () => {
    const { container } = render(<Surface tier={1} bordered>x</Surface>);
    expect(container.firstChild).toHaveClass('border-hair');
  });

  it('uses the element specified by `as` prop', () => {
    const { container } = render(<Surface tier={1} as="section">x</Surface>);
    expect(container.firstChild?.nodeName).toBe('SECTION');
  });

  it('applies shadow-md when raised is true', () => {
    const { container } = render(<Surface tier={2} raised>x</Surface>);
    expect(container.firstChild).toHaveClass('shadow-md');
  });

  it('merges user className with tier classes', () => {
    const { container } = render(<Surface tier={1} className="p-4">x</Surface>);
    expect(container.firstChild).toHaveClass('bg-panel');
    expect(container.firstChild).toHaveClass('p-4');
  });

  it('forwards ref to the underlying element', () => {
    const ref = createRef<HTMLElement>();
    render(<Surface tier={1} ref={ref}>x</Surface>);
    expect(ref.current).not.toBeNull();
  });

  it('applies tier-3 class when tier prop is 3', () => {
    const { container } = render(<Surface tier={3}>x</Surface>);
    expect(container.firstChild).toHaveClass('bg-raised');
  });

  it('forwards arbitrary HTML attributes via ...rest', () => {
    const { container } = render(<Surface tier={1} data-testid="shell" aria-label="main">x</Surface>);
    expect(container.firstChild).toHaveAttribute('data-testid', 'shell');
    expect(container.firstChild).toHaveAttribute('aria-label', 'main');
  });
});
