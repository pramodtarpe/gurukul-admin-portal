import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { ExamManagementComponent } from './exam-management.component';
import { CommunicationService } from '../../service/communication/communication.service';

describe('ExamManagementComponent', () => {
  let component: ExamManagementComponent;
  let fixture: ComponentFixture<ExamManagementComponent>;
  let communicationService: jasmine.SpyObj<CommunicationService>;

  beforeEach(async () => {
    communicationService = jasmine.createSpyObj<CommunicationService>('CommunicationService', [
      'getAllExams',
      'getItemSales',
      'deleteExam'
    ]);
    communicationService.getAllExams.and.returnValue(of({ items: [
      { examId: 'exam-a', title: 'Police practice', examType: 'POLICE_BHARTI', priceTier: 'TIER_BASIC',
        examCreatedDate: Math.floor(Date.now() / 1000) - 86400, totalQuestions: 50, timeLimitMinutes: 45 },
      { examId: 'exam-b', title: 'Other category', examType: 'FREE' }
    ] }));

    await TestBed.configureTestingModule({
      imports: [ExamManagementComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { queryParams: of({ type: 'POLICE_BHARTI' }) }
        }
      ]
    })
    .overrideComponent(ExamManagementComponent, {
      set: {
        providers: [{ provide: CommunicationService, useValue: communicationService }]
      }
    })
    .compileComponents();
    
    fixture = TestBed.createComponent(ExamManagementComponent);
    component = fixture.componentInstance;
    spyOn(component, 'checkDraftExists');
    fixture.detectChanges();
  });

  it('shows only the selected category with date, duration and question count', () => {
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelectorAll('tbody tr').length).toBe(1);
    expect(root.textContent).toContain('Police practice');
    expect(root.textContent).toContain('50 questions');
    expect(root.textContent).toContain('45 min');
    expect(root.querySelector('.time-ago')?.textContent).toContain('1 day ago');
    expect(root.querySelector('tbody a')?.getAttribute('href')).toContain('/edit-exam/exam-a');
  });

  it('shows read-only price badges, preferring the stored tier over legacy amounts', () => {
    const root: HTMLElement = fixture.nativeElement;
    const exam = component.examData[0];
    communicationService.getAllExams.and.returnValue(of({ items: [
      exam,
      { ...exam, examId: 'plus', priceTier: 'TIER_PLUS', priceInPaise: 2000 },
      { ...exam, examId: 'pro', priceTier: 'TIER_PRO' },
      { ...exam, examId: 'free', priceTier: 'FREE', priceInPaise: 1000 },
      { ...exam, examId: 'legacy-paise', priceTier: null, priceInPaise: 1000 },
      { ...exam, examId: 'legacy-rupees', priceTier: null, price: 10 },
      { ...exam, examId: 'unpriced', priceTier: null }
    ] }));
    component.loadExams(component.selectedExamType);
    fixture.detectChanges();

    expect(root.querySelector('th.price-column')?.textContent).toBe('Price');
    const prices = root.querySelectorAll('.exam-price strong');
    expect(Array.from(prices, price => price.textContent?.trim())).toEqual([
      'Basic (Rs. 10)', 'Plus (Rs. 20)', 'Pro (Rs. 30)', 'Free', 'Basic (Rs. 10)', 'Basic (Rs. 10)', 'Free'
    ]);
    expect(root.querySelectorAll('.exam-price strong.free').length).toBe(2);
    expect(Array.from(root.querySelectorAll('tbody tr'), row => !!row.querySelector('.sales-action')))
      .toEqual([true, true, true, false, true, true, false]);
    expect(root.querySelector('.exam-price :is(input, select, button)')).toBeNull();
  });

  it('loads the selected exam’s sales only when its rupee button is clicked', () => {
    const root: HTMLElement = fixture.nativeElement;
    communicationService.getItemSales.and.returnValue(of({
      totalSales: 1, totalRevenueInPaise: 1000, unpricedSales: 0, buyerEmails: ['buyer@example.org']
    }));
    expect(communicationService.getItemSales).not.toHaveBeenCalled();
    const button = root.querySelector<HTMLButtonElement>('[aria-label="View sales: Police practice"]')!;
    expect(button.textContent?.trim()).toBe('Sales');
    button.click();
    fixture.detectChanges();
    expect(communicationService.getItemSales).toHaveBeenCalledOnceWith('EXAM', 'exam-a');
    const dialog = root.querySelector('dialog[open]')!;
    expect(dialog.textContent).toContain('Police practice');
    expect(dialog.textContent).toContain('buyer@example.org');
    expect(dialog.textContent).toContain('₹10');
  });

  it('keeps delete and draft actions behind confirmation', () => {
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('tbody .delete')!.click();
    fixture.detectChanges();
    expect(root.querySelector('ga-confirm-dialog')?.textContent).toContain('Police practice');
    root.querySelector<HTMLButtonElement>('.btn-cancel')!.click();
    component.hasDraft = true;
    fixture.detectChanges();
    expect(communicationService.deleteExam).not.toHaveBeenCalled();
    expect(root.querySelector('a.draft')?.getAttribute('href')).toContain('loadDraft=true');
    root.querySelector<HTMLButtonElement>('button.primary')!.click();
    fixture.detectChanges();
    expect(root.querySelector('ga-confirm-dialog')?.textContent).toContain('Discard Existing Draft?');
  });

  it('keeps long exam titles, prices and actions inside the available workspace', () => {
    const root: HTMLElement = fixture.nativeElement;
    const page = root.querySelector<HTMLElement>('.management-page')!;
    component.examData[0].title = 'पोलीस भरती ' + 'practice'.repeat(20);
    component.hasDraft = true;
    fixture.detectChanges();
    const list = root.querySelector<HTMLElement>('ga-management-list')!;
    for (const width of [220, 290, 450, 680, 800, 1200]) {
      page.style.width = width + 'px';
      expect(list.querySelector('.exam-price strong')!.getBoundingClientRect().width).toBeGreaterThan(0);
      const sales = list.querySelector<HTMLElement>('.sales-action')!;
      const attempts = list.querySelector<HTMLElement>('[aria-label^="View attempts:"]')!;
      expect(sales.offsetWidth).withContext('Exam actions at ' + width).toBe(attempts.offsetWidth);
      expect(sales.offsetWidth).toBeGreaterThan(44);
      expect(list.scrollWidth).withContext('Exam list width ' + width).toBeLessThanOrEqual(list.clientWidth + 1);
      expect(page.scrollWidth).withContext('Exam header width ' + width).toBeLessThanOrEqual(page.clientWidth + 1);
    }
  });
});
