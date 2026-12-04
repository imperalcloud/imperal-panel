import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import SubmitButton from './SubmitButton';

describe('SubmitButton', () => {
  it('renders the default label', () => {
    render(<form><SubmitButton /></form>);
    expect(screen.getByText('Sign In')).toBeTruthy();
  });
  it('renders a custom label', () => {
    render(<form><SubmitButton label="Send reset link" /></form>);
    expect(screen.getByText('Send reset link')).toBeTruthy();
  });
});
