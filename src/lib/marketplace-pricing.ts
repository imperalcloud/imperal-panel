/**
 * How a marketplace app's price is described, in ONE place.
 *
 * WHY THIS FILE EXISTS: these rules used to be private functions inside
 * AppCard. The launchpad now shows marketplace apps too, and copying the
 * rules would have created a second authoritative source -- the kind that drifts
 * quietly until the storefront and the launcher quote different prices for
 * the same app and nobody can say which one is lying.
 *
 * Two independent axes, and conflating them is the mistake this model exists
 * to prevent:
 *
 *   ACQUISITION -- what it costs to GET the app (free vs a paid plugin).
 *   USAGE       -- whether RUNNING it burns tokens (free vs pay per use).
 *
 * An app can be free to install and still cost tokens per action, which is
 * why a single "price" string was never enough.
 *
 * Everything here is derived from real gateway fields only. When the gateway
 * does not publish a number, we say so rather than inventing one: a wrong
 * price is worse than an honest "Get".
 */

export interface PricingPill {
  label: string;
  /** True only when the app is free to acquire AND free to run. */
  free: boolean;
}

/**
 * The badge shown on a card.
 *
 * `price_range` is the min/max token cost across the app's tools; a maximum
 * above zero means at least one tool bills per use, regardless of the
 * headline pricing model.
 */
export function pricingPill(
  model: string,
  priceRange?: [number, number] | null,
): PricingPill {
  const isSubscription = model === 'subscription';
  const hasToolPrices = !!priceRange && priceRange[1] > 0;
  const payPerUse = model === 'per_action' || hasToolPrices;

  if (isSubscription) {
    return {
      label: hasToolPrices ? 'Paid Plugin + Pay Per Use' : 'Paid Plugin',
      free: false,
    };
  }
  if (payPerUse) return { label: 'Pay per use', free: false };
  return { label: 'Free', free: true };
}

/**
 * The compact token sub-line, e.g. "5-20 tok/action".
 *
 * Only meaningful for per-action pricing; returns null otherwise so callers
 * can render nothing without branching on the model themselves.
 */
export function tokHint(
  model: string,
  priceRange?: [number, number] | null,
): string | null {
  if (model !== 'per_action') return null;
  if (!priceRange) return 'billed per use';
  const [min, max] = priceRange;
  return (min === max ? `${min}` : `${min}-${max}`) + ' tok/action';
}

/**
 * The label on the acquire button.
 *
 * The gateway exposes per-tool prices today but no subscription/monthly
 * field, so a subscription app whose price we cannot read says "Get" rather
 * than quoting a number we do not actually have.
 */
export function installLabel(
  installed: boolean,
  model: string,
  pricingConfig?: Record<string, unknown> | null,
): string {
  if (installed) return 'Uninstall';
  if (model !== 'subscription') return 'Install';

  const monthly = (pricingConfig?.subscription_price ??
    pricingConfig?.monthly_price) as number | undefined;
  return typeof monthly === 'number' && monthly > 0 ? `Get for $${monthly}/mo` : 'Get';
}
