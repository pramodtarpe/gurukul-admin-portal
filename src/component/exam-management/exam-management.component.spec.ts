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
      'deleteExam'
    ]);
    communicationService.getAllExams.and.returnValue(of({ items: [
      { examId: 'exam-a', title: 'Police practice', examType: 'POLICE_BHARTI',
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

  it('keeps long exam titles and actions inside the available workspace', () => {
    const root: HTMLElement = fixture.nativeElement;
    const page = root.querySelector<HTMLElement>('.management-page')!;
    component.examData[0].title = 'पोलीस भरती ' + 'practice'.repeat(20);
    component.hasDraft = true;
    fixture.detectChanges();
    const list = root.querySelector<HTMLElement>('ga-management-list')!;
    for (const width of [220, 290, 450, 680, 800, 1200]) {
      page.style.width = width + 'px';
      expect(list.scrollWidth).withContext('Exam list width ' + width).toBeLessThanOrEqual(list.clientWidth + 1);
      expect(page.scrollWidth).withContext('Exam header width ' + width).toBeLessThanOrEqual(page.clientWidth + 1);
    }
  });
});
