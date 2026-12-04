import { useMemo } from 'react';

/**
 * One purchase = one key (billing plan 2): minted when a payment form opens or its purchase
 * changes (amount, plan, period). Every request of that purchase sends it, so a double click
 * or a resubmit is the same Stripe PaymentIntent, while a new purchase gets a new key.
 */
export function usePurchaseKey(...purchase: unknown[]): string {
  return useMemo(() => crypto.randomUUID(), purchase);
}
