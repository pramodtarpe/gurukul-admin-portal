import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { CommunicationService } from '../../service/communication/communication.service';
import { NotificationService } from '../../service/notification.service';
import { ExamBuilderComponent } from './exam-builder.component';

describe('ExamBuilderComponent', () => {
  let component: ExamBuilderComponent;
  let fixture: ComponentFixture<ExamBuilderComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ExamBuilderComponent],
      providers: [
        {
          provide: CommunicationService,
          useValue: {
            generateDiagramPresignedUrl: () => of({ uploadUrl: 'https://example.com', fileUrl: 'https://example.com/file' }),
            uploadFileToS3: () => of({})
          }
        },
        {
          provide: NotificationService,
          useValue: {
            showError: jasmine.createSpy('showError')
          }
        }
      ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ExamBuilderComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  for (const [label, tier] of [
    ['Basic (Rs. 10)', 'TIER_BASIC'],
    ['Elite (Rs. 50)', 'TIER_ELITE'],
    ['Ultra (Rs. 100)', 'TIER_ULTRA']
  ] as const) {
    it(`defaults to Free and publishes a ${tier} exam`, () => {
      const onSave = jasmine.createSpy('onSave');
      component.save.subscribe(onSave);
      spyOn(component, 'saveDraftToStorage').and.resolveTo();
      component.examForm.patchValue({
        title: 'Practice exam',
        totalQuestions: 1,
        timeLimitMinutes: 10,
        examType: 'FOREST_BHARTI'
      });
      fixture.detectChanges();

      const priceSelect: HTMLSelectElement = fixture.nativeElement.querySelector('#exam-price-tier');
      expect(priceSelect.selectedOptions[0].text).toBe('Free');
      priceSelect.selectedIndex = Array.from(priceSelect.options).findIndex(option => option.text === label);
      priceSelect.dispatchEvent(new Event('change'));
      component.triggerSubmit();

      expect(onSave).toHaveBeenCalledOnceWith(jasmine.objectContaining({ priceTier: tier }));
    });
  }

  it('shows an existing price as read-only and preserves it when saving other exam details', () => {
    component.mode = 'edit';
    component.initialData = {
      examId: 'exam-1',
      title: 'Paid exam',
      totalQuestions: 1,
      timeLimitMinutes: 10,
      examType: 'POLICE_BHARTI',
      priceTier: 'TIER_BASIC'
    };
    component.populateForm(component.initialData);
    const onSave = jasmine.createSpy('onSave');
    component.save.subscribe(onSave);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#exam-price-tier')).toBeNull();
    expect(fixture.nativeElement.querySelector('#exam-current-price').textContent).toContain('Basic (Rs. 10)');
    component.examForm.patchValue({ title: 'Edited exam', priceTier: 'FREE' });
    component.triggerSubmit();
    expect(onSave).toHaveBeenCalledOnceWith(jasmine.objectContaining({ title: 'Edited exam' }));
    expect(onSave.calls.mostRecent().args[0].priceTier).toBeUndefined();
  });

  it('renders a compact draft status bar when a draft restore banner is shown', () => {
    component.mode = 'create';
    component.showRestoreBanner = true;
    fixture.detectChanges();

    const draftStatusBar = fixture.nativeElement.querySelector('.draft-status-bar');
    expect(draftStatusBar).toBeTruthy();
  });

  it('swaps to the unsaved state after a restored draft starts changing', () => {
    component.mode = 'create';
    component.showRestoreBanner = true;
    component.hasUnsavedChanges = false;

    (component as any).scheduleDebounceSave();

    expect(component.showRestoreBanner).toBeFalse();
    expect(component.hasUnsavedChanges).toBeTrue();
  });

  it('prefers a restored draft over initial exam data in edit mode', async () => {
    component.mode = 'edit';
    component.initialData = { examId: 'exam-1', title: 'Server title' };
    component.examForm = component['fb'].group({
      examId: ['exam-1'],
      title: [''],
      sections: component['fb'].array([])
    });

    spyOn(component, 'restoreDraftFromStorage').and.resolveTo({ savedAt: '2026-07-20T12:00:00.000Z' });
    const populateSpy = spyOn(component, 'populateForm');

    await (component as any).initializeFormFromDraftOrInitialData();

    expect(component.showRestoreBanner).toBeTrue();
    expect(populateSpy).not.toHaveBeenCalled();
  });

  it('shows the discard dialog when a draft has already been saved', () => {
    component.mode = 'create';
    component.hasUnsavedChanges = false;
    component.showRestoreBanner = false;
    component.lastSavedAtISO = '2026-07-20T12:00:00.000Z';

    component.handleCancelNavigation();

    expect(component.confirmDialogConfig).toBeTruthy();
    expect(component.confirmDialogConfig?.title).toBe('Discard Unsaved Changes');
  });

  it('disables adding sections until the exam metadata is fully valid', () => {
    component.mode = 'create';
    component.examForm.patchValue({
      title: '   ',
      totalQuestions: null,
      totalMarks: null,
      timeLimitMinutes: null,
      examType: ''
    });
    fixture.detectChanges();

    const addSectionButton = fixture.nativeElement.querySelector('.add-section-header-btn');
    expect(addSectionButton.disabled).toBeTrue();
  });

  it('swaps to the saved badge when there is no active draft state', () => {
    component.mode = 'create';
    component.showRestoreBanner = false;
    component.hasUnsavedChanges = false;
    component.lastSavedAtISO = '2026-07-20T12:00:00.000Z';
    fixture.detectChanges();

    const draftStatusBar = fixture.nativeElement.querySelector('.draft-status-bar');
    const savedBadge = fixture.nativeElement.querySelector('.last-saved-indicator');

    expect(draftStatusBar).toBeNull();
    expect(savedBadge).toBeTruthy();
  });
});
