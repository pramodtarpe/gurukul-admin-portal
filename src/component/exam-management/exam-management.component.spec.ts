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
    communicationService.getAllExams.and.returnValue(of({ items: [] }));

    await TestBed.configureTestingModule({
      imports: [ExamManagementComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { queryParams: of({ type: 'EXCLUSIVE_EXAM' }) }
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
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows Add Entitlements first and opens the clicked exclusive exam', () => {
    component.selectedExamType = 'EXCLUSIVE_EXAM';
    component.examData = [{
      examId: 'exclusive-exam-1',
      title: 'Exclusive exam',
      examType: 'EXCLUSIVE_EXAM'
    }];
    fixture.detectChanges();

    const controls: HTMLElement = fixture.nativeElement.querySelector('.exam-controls');
    expect(controls.firstElementChild?.classList.contains('add-entitlement-btn')).toBeTrue();

    (controls.firstElementChild as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(component.selectedExamForEntitlement?.examId).toBe('exclusive-exam-1');
    expect(fixture.nativeElement.querySelector('ga-exclusive-entitlement-dialog')).toBeTruthy();
  });

  it('does not show Add Entitlements for non-exclusive exams', () => {
    component.selectedExamType = 'FREE';
    component.examData = [{ examId: 'free-exam-1', title: 'Free exam', examType: 'FREE' }];
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.add-entitlement-btn')).toBeNull();
  });
});
