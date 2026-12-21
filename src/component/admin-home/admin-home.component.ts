import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { formatRevenue, PRICE_TIERS } from '../../app/models/price-tier';
import {
  CommunicationService,
  DashboardStats,
  SalesBreakdown,
  SalesReport,
  SalesTier
} from '../../service/communication/communication.service';
import { StatTileComponent } from '../stat-tile/stat-tile.component';

const countFormat = new Intl.NumberFormat('en-IN');

@Component({
  selector: 'ga-admin-home',
  standalone: true,
  imports: [RouterLink, StatTileComponent],
  templateUrl: './admin-home.component.html',
  styleUrl: './admin-home.component.scss'
})
export class AdminHomeComponent implements OnInit {
  private readonly service = inject(CommunicationService);
  private readonly destroyRef = inject(DestroyRef);

  readonly actions = [
    // Opening a fresh builder without loadDraft would discard an existing draft.
    { label: 'Exam builder', description: 'Create an exam or resume a draft', icon: 'ph-exam',
      path: '/create-exam', query: { loadDraft: 'true' } },
    { label: 'Upload PDF', description: 'Add study material', icon: 'ph-upload-simple', path: '/upload-file' },
    { label: 'Manage banners', description: 'Update the app carousel', icon: 'ph-images', path: '/ads' },
    { label: 'Maintenance mode', description: 'Check or change app access', icon: 'ph-wrench', path: '/maintenance' }
  ];

  stats?: DashboardStats;
  readonly report = signal<SalesReport | undefined>(undefined);
  readonly salesTypes = [
    { key: 'all', label: 'All' },
    { key: 'exams', label: 'Exams' },
    { key: 'pdfs', label: 'PDFs' }
  ] as const;
  readonly salesType = signal<keyof SalesBreakdown>('all');
  readonly salesPeriod = signal('');
  readonly salesView = computed(() => {
    const report = this.report();
    if (!report) return;
    const type = this.salesType();
    const days = this.salesPeriod();
    const summary = (days ? report.rollingDays?.[days] : report.allTime)?.[type];
    if (!summary) return;
    const current = report.months[report.currentMonth][type];
    const rows = [{
      label: 'Total', count: summary.totalSales, revenue: summary.totalRevenueInPaise,
      monthCount: current.totalSales, monthRevenue: current.totalRevenueInPaise
    }, ...summary.tiers.map(tier => {
      const match = current.tiers.find(row => row.tier === tier.tier);
      const name = this.tierLabels[tier.tier] ?? tier.tier;
      const price = PRICE_TIERS.find(option => option.value === tier.tier)?.priceInPaise;
      return {
        label: price == null ? name : `${name} (${this.formatRevenue(price)})`,
        count: tier.sales, revenue: tier.revenueInPaise,
        monthCount: match?.sales ?? 0, monthRevenue: match ? match.revenueInPaise : 0
      };
    })];
    return { rows, unpriced: summary.unpricedSales, allTime: !days };
  });
  loadingStats = false;
  loadingSales = false;
  outdatedSalesApi = false;
  readonly tierLabels: Record<SalesTier, string> = {
    TIER_BASIC: 'Basic',
    TIER_PLUS: 'Plus',
    TIER_PRO: 'Pro',
    UNCLASSIFIED: 'Unclassified'
  };

  ngOnInit(): void {
    this.fetchDashboardStats();
    this.fetchSales();
  }

  fetchDashboardStats(): void {
    this.loadingStats = true;
    this.service.getDashboardStats().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: stats => {
        this.stats = stats;
        this.loadingStats = false;
      },
      error: () => this.loadingStats = false
    });
  }

  fetchSales(): void {
    this.loadingSales = true;
    this.outdatedSalesApi = false;
    this.service.getSalesReport().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: report => {
        // The older endpoint ignores the breakdown parameter and returns exams only.
        if (report?.allTime && report.months?.[report.currentMonth]) {
          this.report.set(report);
        } else {
          this.outdatedSalesApi = true;
        }
        this.loadingSales = false;
      },
      error: () => this.loadingSales = false
    });
  }

  formatSales(value: number): string {
    return value == null ? '—' : `${countFormat.format(value)} ${value === 1 ? 'sale' : 'sales'}`;
  }

  readonly formatRevenue = formatRevenue;
}
