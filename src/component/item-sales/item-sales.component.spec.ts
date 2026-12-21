import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { ItemSalesComponent } from './item-sales.component';

describe('ItemSalesComponent', () => {
  let fixture: ComponentFixture<ItemSalesComponent>;
  let root: HTMLElement;
  let http: HttpTestingController;
  const request = { method: 'GET', url: environment.apiBase + '/api/admin/dashboard/sales/EXAM/exam-1' };

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [ItemSalesComponent, HttpClientTestingModule] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ItemSalesComponent);
    fixture.componentRef.setInput('type', 'EXAM');
    fixture.componentRef.setInput('itemId', 'exam-1');
    fixture.componentRef.setInput('titleText', 'Practice test');
    root = fixture.nativeElement;
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('searches emails locally without changing sales or revenue', () => {
    http.expectOne(request).flush({
      totalSales: 3, totalRevenueInPaise: 3250, unpricedSales: 0,
      buyerEmails: ['asha@example.org', 'ram@example.org']
    });
    fixture.detectChanges();
    const input = root.querySelector('input')!;
    const search = (text: string) => {
      input.value = text;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    expect(root.querySelector('h4')?.textContent).toContain('Buyers (2)');
    search('  ASHA ');
    expect(root.querySelector('ul')?.textContent).toContain('asha@example.org');
    expect(root.querySelector('ul')?.textContent).not.toContain('ram@example.org');
    search('unknown');
    expect(root.querySelector('ul')?.textContent).toContain('No matching email');
    expect(Array.from(root.querySelectorAll('dd'), cell => cell.textContent)).toEqual(['3', '₹32.5']);
    search('');
    expect(root.querySelectorAll('li').length).toBe(2);
  });

  it('retries a failed request and distinguishes missing prices from zero revenue', () => {
    http.expectOne(request).flush(null, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(root.querySelector('dl')).toBeNull();
    root.querySelector<HTMLButtonElement>('[role=alert] button')!.click();
    http.expectOne(request).flush({
      totalSales: 1, totalRevenueInPaise: null, unpricedSales: 1, buyerEmails: []
    });
    fixture.detectChanges();
    expect(root.querySelector('dl')?.textContent).toContain('—');
    expect(root.textContent).toContain('without a recorded INR price');
    expect(root.textContent).toContain('No buyer emails recorded');
  });

  it('closes the native dialog and cancels an unfinished request on teardown', async () => {
    const pending = http.expectOne(request);
    expect(root.textContent).toContain('Loading sales');
    const closed = new Promise<void>(resolve => fixture.componentInstance.closed.subscribe(() => resolve()));
    root.querySelector<HTMLButtonElement>('[aria-label="Close sales"]')!.click();
    await closed;
    expect(root.querySelector('dialog[open]')).toBeNull();
    fixture.destroy();
    expect(pending.cancelled).toBeTrue();
  });
});
