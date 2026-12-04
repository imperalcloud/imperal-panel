import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { createRef } from 'react';
import { Stack } from '@/components/primitives/Stack';

describe('<Stack>', () => {
  it('applies gap-N class', () => {
    const { container } = render(<Stack gap={3}>x</Stack>);
    expect(container.firstChild).toHaveClass('gap-3');
  });

  it('applies surface tier when surface prop is set', () => {
    const { container } = render(<Stack gap={2} surface={1}>x</Stack>);
    expect(container.firstChild).toHaveClass('bg-panel');
  });

  it('no surface class when surface prop is undefined', () => {
    const { container } = render(<Stack gap={2}>x</Stack>);
    expect(container.firstChild).not.toHaveClass('bg-app');
    expect(container.firstChild).not.toHaveClass('bg-panel');
    expect(container.firstChild).not.toHaveClass('bg-card');
  });

  it('applies flex-col by default', () => {
    const { container } = render(<Stack gap={1}>x</Stack>);
    expect(container.firstChild).toHaveClass('flex');
    expect(container.firstChild).toHaveClass('flex-col');
  });

  it('supports horizontal direction', () => {
    const { container } = render(<Stack gap={1} direction="row">x</Stack>);
    expect(container.firstChild).toHaveClass('flex-row');
  });

  it('forwards ref to the underlying div', () => {
    const ref = createRef<HTMLDivElement>();
    render(<Stack gap={1} ref={ref}>x</Stack>);
    expect(ref.current).not.toBeNull();
  });

  it('applies items-center when align="center"', () => {
    const { container } = render(<Stack gap={1} align="center">x</Stack>);
    expect(container.firstChild).toHaveClass('items-center');
  });

  it('applies justify-between when justify="between"', () => {
    const { container } = render(<Stack gap={1} justify="between">x</Stack>);
    expect(container.firstChild).toHaveClass('justify-between');
  });
});
