import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { usePurchaseKey } from './usePurchaseKey';

describe('usePurchaseKey', () => {
  it('keeps the key while the purchase is the same (double click, re-render)', () => {
    const { result, rerender } = renderHook(({ open, tokens }) => usePurchaseKey(open, tokens), {
      initialProps: { open: true, tokens: 5000 },
    });
    const first = result.current;
    rerender({ open: true, tokens: 5000 });
    expect(result.current).toBe(first);
  });

  it('mints a new key for a new purchase (other amount, or the form opened again)', () => {
    const { result, rerender } = renderHook(({ open, tokens }) => usePurchaseKey(open, tokens), {
      initialProps: { open: true, tokens: 5000 },
    });
    const first = result.current;
    rerender({ open: true, tokens: 9000 });
    const second = result.current;
    rerender({ open: false, tokens: 9000 });
    rerender({ open: true, tokens: 9000 });
    expect(second).not.toBe(first);
    expect(result.current).not.toBe(second);
    expect(result.current).toMatch(/^[0-9a-f-]{36}$/);
  });
});
