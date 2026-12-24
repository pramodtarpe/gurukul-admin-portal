import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { CommunicationService, DashboardStats, SalesReport, SalesSummary } from '../../service/communication/communication.service';
import { AdminHomeComponent } from './admin-home.component';

describe('Dashboard requests', () => {
  it('requests only the admin totals and sales endpoints, even when sales fail', () => {
    TestBed.configureTestingModule({
      imports: [AdminHomeComponent, HttpClientTestingModule],
      providers: [provideRouter([])]
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AdminHomeComponent);
    fixture.detectChanges();
    const base = environment.apiBase + '/api/admin/dashboard';
    http.expectOne({ method: 'GET', url: base + '/stats' }).flush({ totalUsers: 1, totalExams: 2, totalPdfs: 3 });
    http.expectOne({ method: 'GET', url: base + '/sales?breakdown=true' }).flush(null, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.sales [role=alert]')).not.toBeNull();
    http.verify();
  });
});

describe('AdminHomeComponent', () => {
  let fixture: ComponentFixture<AdminHomeComponent>;
  let root: HTMLElement;
  let service: jasmine.SpyObj<CommunicationService>;
  const stats = { totalUsers: 1234567, totalExams: 0, totalPdfs: 58 };
  const sales: SalesSummary = {
    totalSales: 123460, totalRevenueInPaise: 123465000, unpricedSales: 0,
    tiers: [
      { tier: 'TIER_BASIC', sales: 123457, revenueInPaise: 123457000 },
      { tier: 'TIER_PLUS', sales: 1, revenueInPaise: 2000 },
      { tier: 'TIER_PRO', sales: 2, revenueInPaise: 6000 },
      { tier: 'TIER_ELITE', sales: 0, revenueInPaise: 0 },
      { tier: 'TIER_ULTRA', sales: 0, revenueInPaise: 0 }
    ]
  };
  const empty: SalesSummary = {
    totalSales: 0, totalRevenueInPaise: 0, unpricedSales: 0,
    tiers: sales.tiers.map(({ tier }) => ({ tier, sales: 0, revenueInPaise: 0 }))
  };
  const december: SalesSummary = {
    totalSales: 3, totalRevenueInPaise: 4000, unpricedSales: 0,
    tiers: [
      { tier: 'TIER_BASIC', sales: 2, revenueInPaise: 2000 },
      { tier: 'TIER_PLUS', sales: 1, revenueInPaise: 2000 },
      { tier: 'TIER_PRO', sales: 0, revenueInPaise: 0 }
    ]
  };
  const november: SalesSummary = {
    totalSales: 123457, totalRevenueInPaise: 123461000, unpricedSales: 0,
    tiers: [
      { tier: 'TIER_BASIC', sales: 123455, revenueInPaise: 123455000 },
      { tier: 'TIER_PLUS', sales: 0, revenueInPaise: 0 },
      { tier: 'TIER_PRO', sales: 2, revenueInPaise: 6000 }
    ]
  };
  const report: SalesReport = {
    currency: 'INR', currentMonth: '2026-12',
    allTime: { all: sales, exams: november, pdfs: december },
    months: {
      '2026-12': { all: december, exams: empty, pdfs: december },
      '2026-11': { all: november, exams: november, pdfs: empty }
    },
    rollingDays: {
      30: { all: december, exams: empty, pdfs: december },
      60: {
        all: { ...december, totalSales: 5, totalRevenueInPaise: 10000,
          tiers: [december.tiers[0], december.tiers[1], november.tiers[2]] },
        exams: { ...empty, totalSales: 2, totalRevenueInPaise: 6000,
          tiers: [empty.tiers[0], empty.tiers[1], november.tiers[2]] },
        pdfs: december
      },
      90: { all: sales, exams: november, pdfs: december }
    }
  };

  beforeEach(() => {
    service = jasmine.createSpyObj<CommunicationService>('CommunicationService', ['getDashboardStats', 'getSalesReport']);
    service.getDashboardStats.and.returnValue(of(stats));
    service.getSalesReport.and.returnValue(of(report));
    TestBed.configureTestingModule({
      imports: [AdminHomeComponent],
      providers: [provideRouter([]), { provide: CommunicationService, useValue: service }]
    });
    fixture = TestBed.createComponent(AdminHomeComponent);
    root = fixture.nativeElement;
  });

  it('links totals and shortcuts to the right tools without clearing an exam draft', () => {
    fixture.detectChanges();
    const links = Array.from(root.querySelectorAll('a'), link => link.getAttribute('href'));
    expect(links).toEqual(['/users', '/exam', '/file', '/create-exam?loadDraft=true', '/upload-file', '/ads', '/maintenance']);
    expect(root.querySelector('#news-heading')).toBeNull();
    expect(root.querySelector('[href="/users"]')?.textContent).toContain('12,34,567');
    expect(root.querySelector('[href="/exam"]')?.textContent).toContain('0');
    expect(root.querySelector('[href="/file"]')?.textContent).toContain('58');
    expect(root.textContent).toContain('6 hours');
  });

  it('shows all-time and monthly sales and revenue in rupees, including tiers with no sales', () => {
    fixture.detectChanges();
    expect(root.querySelector('#sales-heading')?.textContent).toBe('Sales');
    expect(Array.from(root.querySelectorAll('.summary dd'), cell =>
      Array.from(cell.children, value => value.textContent))).toEqual([
      ['₹12,34,650', '1,23,460 sales'], ['₹40', '3 sales']
    ]);
    const rows = Array.from(root.querySelectorAll('.sales tbody tr'), row =>
      Array.from(row.querySelectorAll('th, strong, small'), cell => cell.textContent?.trim()));
    expect(rows).toEqual([
      ['Basic (₹10)', '₹12,34,570', '1,23,457 sales', '₹20', '2 sales'],
      ['Plus (₹20)', '₹20', '1 sale', '₹20', '1 sale'],
      ['Pro (₹30)', '₹60', '2 sales', '₹0', '0 sales'],
      ['Elite (₹50)', '₹0', '0 sales', '₹0', '0 sales'],
      ['Ultra (₹100)', '₹0', '0 sales', '₹0', '0 sales']
    ]);
  });

  it('shows tier shares by sale count for the selected period and type, including small and empty shares', () => {
    fixture.detectChanges();
    const shares = () => Array.from(root.querySelectorAll('.share'), cell => cell.textContent?.trim());
    expect(shares()).toEqual(['>99%', '<1%', '<1%', '0%', '0%']);
    const period = root.querySelector<HTMLSelectElement>('.filters select')!;
    period.value = '30';
    period.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(shares()).toEqual(['67%', '33%', '0%']);
    const bar = root.querySelector<HTMLElement>('.share .track')!;
    const fill = bar.firstElementChild!.getBoundingClientRect().width;
    expect(fill / bar.getBoundingClientRect().width).toBeCloseTo(2 / 3, 2);
    root.querySelectorAll<HTMLButtonElement>('.types button')[1].click();
    fixture.detectChanges();
    expect(shares()).toEqual(empty.tiers.map(() => '—'));
    expect(bar.firstElementChild!.getBoundingClientRect().width).toBe(0);
  });

  it('filters by type and rolling IST period without additional requests', () => {
    fixture.detectChanges();
    const types = root.querySelectorAll<HTMLButtonElement>('.types button');
    const period = root.querySelector<HTMLSelectElement>('.filters select')!;
    const choosePeriod = (days: string) => {
      period.value = days;
      period.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    };
    const totals = () => Array.from(root.querySelectorAll('.summary strong'), cell => cell.textContent);
    expect(types[0].getAttribute('aria-pressed')).toBe('true');
    expect(period.value).toBe('');
    expect(Array.from(period.options, option => option.textContent)).toEqual([
      'All time', 'Last 30 days', 'Last 60 days', 'Last 90 days'
    ]);
    expect(totals()).toEqual(['₹12,34,650', '₹40']);
    types[1].click();
    fixture.detectChanges();
    expect(totals()).toEqual(['₹12,34,610', '₹0']);
    choosePeriod('30');
    expect(totals()).toEqual(['0 sales', '₹0']);
    types[2].click();
    fixture.detectChanges();
    expect(types[2].getAttribute('aria-pressed')).toBe('true');
    expect(totals()).toEqual(['3 sales', '₹40']);
    expect(root.querySelector('.sales tbody tr:first-child th')?.textContent?.trim()).toBe('Basic (₹10)');
    expect(root.querySelector('.sales tbody tr:first-child')?.textContent).toContain('2 sales');
    choosePeriod('60');
    expect(totals()).toEqual(['3 sales', '₹40']);
    types[0].click();
    fixture.detectChanges();
    expect(totals()).toEqual(['5 sales', '₹100']);
    choosePeriod('90');
    expect(totals()).toEqual(['1,23,460 sales', '₹12,34,650']);
    choosePeriod('');
    expect(totals()).toEqual(['₹12,34,650', '₹40']);
    expect(service.getSalesReport).toHaveBeenCalledTimes(1);
  });

  it('keeps all-time data available without guessing a rolling period from monthly totals', () => {
    service.getSalesReport.and.returnValue(of({ ...report, rollingDays: undefined }));
    fixture.detectChanges();
    expect(root.querySelector('.summary')?.textContent).toContain('₹12,34,650');
    const period = root.querySelector<HTMLSelectElement>('.filters select')!;
    period.value = '30';
    period.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(root.querySelector('.sales [role=alert]')?.textContent).toContain('Update the sales API');
    expect(root.querySelector('.sales table')).toBeNull();
  });

  it('does not present the legacy exams-only response as all sales', () => {
    service.getSalesReport.and.returnValue(of(empty as unknown as SalesReport));
    fixture.detectChanges();
    expect(root.querySelector('.sales [role=alert]')?.textContent).toContain('only reports exam sales');
    expect(root.querySelector('.sales table')).toBeNull();
  });

  it('distinguishes an unpriced legacy sale from zero revenue', () => {
    const unpriced: SalesSummary = {
      ...sales, totalSales: sales.totalSales + 1, unpricedSales: 1,
      tiers: [...sales.tiers, { tier: 'UNCLASSIFIED', sales: 1, revenueInPaise: null }]
    };
    service.getSalesReport.and.returnValue(of({ ...report, allTime: { ...report.allTime, all: unpriced } }));
    fixture.detectChanges();
    const row = root.querySelector('.sales tbody tr:last-child');
    expect(row?.querySelector('th')?.textContent?.trim()).toBe('Unclassified');
    expect(row?.querySelector('strong')?.textContent).toBe('—');
    expect(row?.querySelector('td:last-child strong')?.textContent).toBe('₹0');
    expect(root.querySelector('.price-note')?.textContent).toContain('excludes 1 sale without a recorded INR price');
  });

  it('loads sales independently and cancels pending totals on navigation', () => {
    const pending = new Subject<DashboardStats>();
    service.getDashboardStats.and.returnValue(pending);
    fixture.detectChanges();
    expect(root.querySelector('.totals')?.getAttribute('aria-busy')).toBe('true');
    expect(service.getSalesReport).toHaveBeenCalledTimes(1);
    expect(root.querySelector('.sales .summary')?.textContent).toContain('1,23,460 sales');
    fixture.destroy();
    expect(pending.observed).toBeFalse();
  });

  it('distinguishes unavailable totals from zero and retries only the failed request', () => {
    service.getDashboardStats.and.returnValues(throwError(() => new Error('Offline')), of(stats));
    fixture.detectChanges();
    expect(root.querySelector('.totals [role=alert]')).not.toBeNull();
    expect(root.querySelector('.totals strong')?.textContent).toBe('—');
    root.querySelector<HTMLButtonElement>('.totals button')!.click();
    fixture.detectChanges();
    expect(root.querySelector('.totals [role=alert]')).toBeNull();
    expect(root.querySelector('.totals strong')?.textContent).toBe('12,34,567');
    expect(service.getSalesReport).toHaveBeenCalledTimes(1);
  });

  it('does not show zeros on a sales error and retries without reloading academy totals', () => {
    const zero = { all: empty, exams: empty, pdfs: empty };
    const noSales = { ...report, allTime: zero, months: { '2026-12': zero } };
    service.getSalesReport.and.returnValues(throwError(() => new Error('Offline')), of(noSales));
    fixture.detectChanges();
    expect(root.querySelector('.sales [role=alert]')).not.toBeNull();
    expect(root.querySelector('.sales table')).toBeNull();
    expect(root.querySelector('.totals strong')?.textContent).toBe('12,34,567');
    root.querySelector<HTMLButtonElement>('.sales [role=alert] button')!.click();
    fixture.detectChanges();
    expect(root.querySelector('.sales [role=alert]')).toBeNull();
    expect(root.querySelector('.sales .summary')?.textContent).toContain('0 sales');
    expect(root.querySelectorAll('.sales tbody tr').length).toBe(empty.tiers.length);
    expect(service.getDashboardStats).toHaveBeenCalledTimes(1);
  });

  it('shows a loading state and cancels an outstanding sales request on navigation', () => {
    const pending = new Subject<SalesReport>();
    service.getSalesReport.and.returnValue(pending);
    fixture.detectChanges();
    expect(root.querySelector('.sales [role=status]')?.textContent).toContain('Loading sales');
    expect(root.querySelector('.sales')?.getAttribute('aria-busy')).toBe('true');
    fixture.destroy();
    expect(pending.observed).toBeFalse();
  });

  it('fits large totals and sales in phone, tablet and desktop workspaces', async () => {
    fixture.detectChanges();
    const images = Array.from(root.querySelectorAll<HTMLImageElement>('.totals img'));
    await Promise.all(images.map(image => image.decode()));
    const totals = root.querySelectorAll<HTMLElement>('ga-stat-tile');
    for (const width of [220, 300, 400, 450, 480, 550, 620, 745, 850, 1024, 1360, 1600]) {
      root.style.width = width + 'px';
      const elements = root.querySelectorAll<HTMLElement>(
        '.panel, th, td, a, .filters, .types button, .period, .summary > div, .share'
      );
      for (const element of [root, ...Array.from(elements)]) {
        expect(element.scrollWidth).withContext(width + 'px: ' + element.className)
          .toBeLessThanOrEqual(element.clientWidth + 1);
      }
      expect(images.every(image => image.clientWidth > 0)).withContext(width + 'px artwork').toBeTrue();
      const tier = root.querySelector<HTMLElement>('.sales tbody th')!;
      const amount = root.querySelector<HTMLElement>('.sales tbody td:nth-child(3)')!;
      if (width <= 400) expect(amount.offsetTop).toBeGreaterThan(tier.offsetTop);
      if (width >= 745) expect(amount.offsetTop).toBe(tier.offsetTop);
      const singleRow = totals[0].offsetTop === totals[2].offsetTop;
      if (width <= 480) expect(singleRow).toBeFalse();
      if (width >= 850) expect(singleRow).toBeTrue();
    }
  });
});
