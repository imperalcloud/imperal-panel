import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ResetPasswordForm from './ResetPasswordForm';

describe('ResetPasswordForm', () => {
  it('shows a mismatch hint and disables submit until passwords match', () => {
    render(<ResetPasswordForm action={vi.fn()} token="t1" />);
    const inputs = document.querySelectorAll('input[type="password"]');
    fireEvent.change(inputs[0], { target: { value: 'brandnewpass99' } });
    fireEvent.change(inputs[1], { target: { value: 'different' } });
    expect(screen.getByText(/don.t match/i)).toBeTruthy();
    const submit = screen.getByRole('button', { name: /update password/i }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.change(inputs[1], { target: { value: 'brandnewpass99' } });
    expect(submit.disabled).toBe(false);
  });
});
