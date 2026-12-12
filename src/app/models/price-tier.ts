export const PRICE_TIERS = [
  { label: 'FREE', priceInPaise: 0 },
  { label: 'Tier_basic', priceInPaise: 1_000 }
] as const;

export function getPriceTierLabel(priceInPaise: number): string | undefined {
  return PRICE_TIERS.find(tier => tier.priceInPaise === priceInPaise)?.label;
}
