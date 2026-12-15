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
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });


});
