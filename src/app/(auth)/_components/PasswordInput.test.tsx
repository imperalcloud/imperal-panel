import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import PasswordInput from './PasswordInput';

describe('PasswordInput', () => {
  it('toggles between password and text', () => {
    render(<PasswordInput name="password" />);
    const input = document.querySelector('input[name="password"]') as HTMLInputElement;
    expect(input.type).toBe('password');
    fireEvent.click(screen.getByLabelText('Show password'));
    expect(input.type).toBe('text');
    fireEvent.click(screen.getByLabelText('Hide password'));
    expect(input.type).toBe('password');
  });

  it('reflects a controlled value and emits onChange', () => {
    const onChange = vi.fn();
    render(<PasswordInput name="pw" value="abc" onChange={onChange} />);
    const input = document.querySelector('input[name="pw"]') as HTMLInputElement;
    expect(input.value).toBe('abc');
    fireEvent.change(input, { target: { value: 'abcd' } });
    expect(onChange).toHaveBeenCalledWith('abcd');
  });
});
