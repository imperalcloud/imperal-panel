import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, afterEach } from 'vitest';
import CreditsIcon from './CreditsIcon';

afterEach(() => cleanup());

describe('CreditsIcon', () => {
  it('renders the canonical credits glyph (circle + currency mark) like the System Tray', () => {
    const { container } = render(<CreditsIcon />);
    expect(container.querySelector('svg')).toBeTruthy();
    expect(container.querySelector('circle')).toBeTruthy();
    expect(container.querySelector('path[d^="M12 7v10"]')).toBeTruthy();
    // never the old lightning-bolt path
    expect(container.innerHTML).not.toContain('M13 2 3 14h7');
  });

  it('passes through className for size + color', () => {
    const { container } = render(<CreditsIcon className="w-4 h-4 text-red-400" />);
    expect(container.querySelector('svg.w-4')).toBeTruthy();
  });
});
