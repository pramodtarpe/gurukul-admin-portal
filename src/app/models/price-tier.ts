export const PRICE_TIERS = [
  { value: 'FREE', label: 'Free', priceInPaise: 0 },
  { value: 'TIER_BASIC', label: 'Basic (Rs. 10)', priceInPaise: 1_000 },
  { value: 'TIER_PLUS', label: 'Plus (Rs. 20)', priceInPaise: 2_000 },
  { value: 'TIER_PRO', label: 'Pro (Rs. 30)', priceInPaise: 3_000 },
  { value: 'TIER_ELITE', label: 'Elite (Rs. 50)', priceInPaise: 5_000 },
  { value: 'TIER_ULTRA', label: 'Ultra (Rs. 100)', priceInPaise: 10_000 }
] as const;

export type PriceTier = typeof PRICE_TIERS[number]['value'];

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2
});

export function formatRevenue(paise: number | null): string {
  return paise == null ? '—' : inr.format(paise / 100);
}

export function resolvePriceTier(priceTier?: string | null, legacyPriceInPaise = 0): string {
  return priceTier ?? (legacyPriceInPaise > 0 ? 'TIER_BASIC' : 'FREE');
}

export function getPriceTierLabel(priceTier?: string | null, legacyPriceInPaise = 0): string {
  const tier = resolvePriceTier(priceTier, legacyPriceInPaise);
  return PRICE_TIERS.find(option => option.value === tier)?.label ?? tier;
}
