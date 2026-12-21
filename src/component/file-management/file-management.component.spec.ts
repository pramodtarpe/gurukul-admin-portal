import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { CommunicationService } from '../../service/communication/communication.service';
import { FileManagementComponent } from './file-management.component';

describe('FileManagementComponent', () => {
  let fixture: ComponentFixture<FileManagementComponent>;
  let communication: jasmine.SpyObj<CommunicationService>;
  let root: HTMLElement;

  beforeEach(async () => {
    communication = jasmine.createSpyObj<CommunicationService>('CommunicationService', ['getAllPdfs', 'getItemSales']);
    const now = Math.floor(Date.now() / 1000);
    communication.getAllPdfs.and.returnValue(of({
      items: [
        { pdfId: 'pdf-1', title: 'Legacy PDF', examType: 'FOREST_BHARTI' },
        { pdfId: 'pdf-2', title: 'Free PDF', examType: 'FOREST_BHARTI', priceInPaise: 0, createdDate: now - 120 },
        { pdfId: 'pdf-3', title: 'Tier PDF', examType: 'FOREST_BHARTI', priceInPaise: 1000, createdDate: now - 3600 },
        { pdfId: 'pdf-4', title: 'Legacy Paid PDF', examType: 'FOREST_BHARTI', priceInPaise: 1250,
          createdDate: now - 3 * 86400, fileUrl: 'https://example.com/study.pdf' }
      ],
      lastEvaluatedKey: 'next-files'
    }));

    await TestBed.configureTestingModule({
      imports: [FileManagementComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { queryParamMap: of(convertToParamMap({ type: 'FOREST_BHARTI' })) } }
      ]
    })
    .overrideComponent(FileManagementComponent, {
      set: { providers: [{ provide: CommunicationService, useValue: communication }] }
    })
    .compileComponents();
    
    fixture = TestBed.createComponent(FileManagementComponent);
    root = fixture.nativeElement;
    fixture.detectChanges();
  });

  it('shows the upload date and age for each dated PDF without inventing a legacy date', () => {
    const rows = root.querySelectorAll('tbody tr');
    expect(rows[0].textContent).toContain('Date unavailable');
    expect(rows[0].querySelector('time')).toBeNull();
    expect(Array.from(root.querySelectorAll('time .time-ago'), el => el.textContent?.trim()))
      .toEqual(['2 minutes ago', '1 hour ago', '3 days ago']);
    const time = rows[1].querySelector('time')!;
    expect(time.dateTime).toBe(new Date(fixture.componentInstance.pdfData[1].createdDate! * 1000).toISOString());
    expect(time.title).toBeTruthy();
    expect(root.querySelectorAll('tbody a[target="_blank"]').length).toBe(1);
  });

  it('searches the current page and resets search and pagination when switching categories', () => {
    const search = root.querySelector('input[type=search]') as HTMLInputElement;
    search.value = '  LEGACY ';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(root.querySelectorAll('tbody tr').length).toBe(2);
    expect(root.querySelector('footer')?.textContent).toContain('2 of 4 files on this page');
    expect(communication.getAllPdfs).toHaveBeenCalledTimes(1);
    root.querySelector<HTMLButtonElement>('[title="Police"]')!.click();
    fixture.detectChanges();
    expect(search.value).toBe('');
    expect(communication.getAllPdfs).toHaveBeenCalledWith('POLICE_BHARTI', undefined);
    expect(root.querySelector('a.primary')?.getAttribute('href')).toContain('type=POLICE_BHARTI');
    expect(root.querySelectorAll('tbody tr').length).toBe(4);
  });

  it('clears a search with no matches and supports the compact category picker', () => {
    root.querySelector<HTMLElement>('.management-page')!.style.width = '290px';
    const picker = root.querySelector('select')!;
    expect(picker.getBoundingClientRect().width).toBeGreaterThan(0);
    expect(picker.value).toBe('FOREST_BHARTI');
    const search = root.querySelector('input')!;
    search.value = 'no such PDF';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(root.textContent).toContain('No matches on this page');
    root.querySelector<HTMLButtonElement>('.state button')!.click();
    fixture.detectChanges();
    expect(root.querySelectorAll('tbody tr').length).toBe(4);
    picker.value = 'FREE';
    picker.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(communication.getAllPdfs.calls.mostRecent().args).toEqual(['FREE', undefined]);
  });

  it('retries the failed page and can return to the previous page', () => {
    spyOn(console, 'error');
    communication.getAllPdfs.and.returnValue(throwError(() => new Error('Offline')));
    root.querySelector<HTMLButtonElement>('[aria-label="Next page"]')!.click();
    fixture.detectChanges();
    expect(root.querySelector('[role=alert]')?.textContent).toContain('Couldn’t load files');
    communication.getAllPdfs.and.returnValue(of({ items: [] }));
    root.querySelector<HTMLButtonElement>('[role=alert] button')!.click();
    fixture.detectChanges();
    expect(communication.getAllPdfs.calls.mostRecent().args).toEqual(['FOREST_BHARTI', 'next-files']);
    expect(root.textContent).toContain('Page 2');
    root.querySelector<HTMLButtonElement>('[aria-label="Previous page"]')!.click();
    fixture.detectChanges();
    expect(communication.getAllPdfs.calls.mostRecent().args).toEqual(['FOREST_BHARTI', undefined]);
    expect(root.textContent).toContain('No files in this category');
  });

  it('keeps long file names, price, dates and actions within the list on narrow and wide screens', () => {
    const page = root.querySelector<HTMLElement>('.management-page')!;
    fixture.componentInstance.pdfData[3].title = 'वनरक्षक भरती ' + 'study-material'.repeat(10);
    fixture.detectChanges();
    const list = root.querySelector<HTMLElement>('ga-management-list')!;
    for (const width of [220, 290, 450, 680, 800, 1200]) {
      page.style.width = width + 'px';
      expect(list.scrollWidth).withContext('File list width ' + width).toBeLessThanOrEqual(list.clientWidth + 1);
      expect(root.querySelector('tbody tr:last-child .time-ago')!.getBoundingClientRect().width).toBeGreaterThan(0);
      const sales = list.querySelector<HTMLElement>('tbody tr:last-child .sales-action')!;
      const view = list.querySelector<HTMLElement>('tbody tr:last-child a')!;
      expect(sales.offsetWidth).withContext('PDF actions at ' + width).toBe(view.offsetWidth);
      expect(sales.offsetWidth).toBeGreaterThan(44);
    }
  });

  it('offers sales only for paid PDFs and opens the selected file even without a preview URL', () => {
    communication.getItemSales.and.returnValue(of({
      totalSales: 0, totalRevenueInPaise: 0, unpricedSales: 0, buyerEmails: []
    }));
    expect(communication.getItemSales).not.toHaveBeenCalled();
    const buttons = root.querySelectorAll<HTMLButtonElement>('.sales-action');
    expect(Array.from(buttons, button => button.getAttribute('aria-label'))).toEqual([
      'View sales: Tier PDF', 'View sales: Legacy Paid PDF'
    ]);
    expect(buttons[0].textContent?.trim()).toBe('Sales');
    buttons[0].click();
    fixture.detectChanges();
    expect(communication.getItemSales).toHaveBeenCalledOnceWith('PDF', 'pdf-3');
    const dialog = root.querySelector('dialog[open]')!;
    expect(dialog.textContent).toContain('Tier PDF');
    expect(dialog.textContent).toContain('No sales yet');
    expect(dialog.textContent).toContain('₹0');
  });

  it('uses the PDF tier before legacy price data to decide whether to show sales', () => {
    fixture.componentInstance.pdfData[0].priceTier = 'TIER_PLUS';
    fixture.componentInstance.pdfData[3].priceTier = 'FREE';
    fixture.detectChanges();
    expect(root.querySelector('tbody tr:first-child .sales-action')).not.toBeNull();
    expect(root.querySelector('tbody tr:last-child .sales-action')).toBeNull();
  });

  it('displays the stored PDF price without offering an edit action', () => {
    const prices: NodeListOf<HTMLElement> = fixture.nativeElement.querySelectorAll('.pdf-price strong');
    expect(Array.from(prices, price => price.textContent?.trim())).toEqual([
      'Free', 'Free', 'Basic (Rs. 10)', 'Basic (Rs. 10)'
    ]);
    expect(fixture.nativeElement.querySelector('.pdf-list-wrapper select, .pdf-list-wrapper .save-price-btn')).toBeNull();
  });
});
