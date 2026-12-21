import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { getPriceTierLabel, PRICE_TIERS, resolvePriceTier } from '../../app/models/price-tier';

@Component({
  selector: 'ga-price-badge',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<strong [class.free]="tier() === 'FREE'">{{ label() }}</strong>`,
  styles: `
    strong {
      display: inline-block;
      padding: 0.25rem 0.65rem;
      font-size: 0.8125rem;
      font-weight: 600;
      color: #5145b8;
      background: #f1f0ff;
      border-radius: 6px;
      overflow-wrap: anywhere;
    }
    strong.free {
      color: #067653;
      background: #e6f8ef;
    }
  `
})
export class PriceBadgeComponent {
  readonly priceTier = input<string | null>();
  readonly priceInPaise = input<number | null>();

  readonly tier = computed(() => resolvePriceTier(this.priceTier(), this.priceInPaise() ?? 0));
  readonly isPaid = computed(() => PRICE_TIERS.some(option => option.value === this.tier() && option.priceInPaise > 0));
  readonly label = computed(() => getPriceTierLabel(this.tier()));
}
