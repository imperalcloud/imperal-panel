import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import AuthShell from './AuthShell';

describe('AuthShell', () => {
  it('renders children and the canonical footer', () => {
    render(<AuthShell><div data-testid="slot">hi</div></AuthShell>);
    expect(screen.getByTestId('slot')).toBeTruthy();
    expect(screen.getByText(/the ICNLI AI Cloud OS/)).toBeTruthy();
    expect(screen.getByText(/© 2026 Imperal, Inc\./)).toBeTruthy();
  });
});
