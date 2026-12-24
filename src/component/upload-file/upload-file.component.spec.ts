import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { NEVER, of } from 'rxjs';

import { CommunicationService } from '../../service/communication/communication.service';
import { UploadFileComponent } from './upload-file.component';

describe('UploadFileComponent', () => {
  let component: UploadFileComponent;
  let fixture: ComponentFixture<UploadFileComponent>;
  let communication: jasmine.SpyObj<CommunicationService>;

  beforeEach(async () => {
    communication = jasmine.createSpyObj<CommunicationService>('CommunicationService', [
      'generatePdfPresignedUrl', 'uploadFileToS3', 'confirmPdfUpload'
    ]);
    communication.generatePdfPresignedUrl.and.returnValue(of({ presignedUrl: 'https://example.com/upload', fileKey: 'pdf-key' }));
    communication.uploadFileToS3.and.returnValue(of(null));
    communication.confirmPdfUpload.and.returnValue(NEVER);

    await TestBed.configureTestingModule({
      imports: [UploadFileComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ type: 'FOREST_BHARTI' }) } } },
        { provide: CommunicationService, useValue: communication }
      ]
    })
    .compileComponents();
    
    fixture = TestBed.createComponent(UploadFileComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  for (const [label, tier] of [
    ['Basic (Rs. 10)', 'TIER_BASIC'],
    ['Elite (Rs. 50)', 'TIER_ELITE'],
    ['Ultra (Rs. 100)', 'TIER_ULTRA']
  ] as const) {
    it(`sends the selected ${tier} tier when confirming the upload`, async () => {
      await fixture.whenStable();
      const priceSelect: HTMLSelectElement = fixture.nativeElement.querySelector('#upload-price-tier');
      expect(priceSelect.selectedOptions[0].text).toBe('Free');
      priceSelect.selectedIndex = Array.from(priceSelect.options).findIndex(option => option.text === label);
      priceSelect.dispatchEvent(new Event('change'));
      component.pdfTitle = 'Practice PDF';
      component.selectedFile = new File(['%PDF-'], 'practice.pdf', { type: 'application/pdf' });

      component.onUpload();

      expect(communication.confirmPdfUpload).toHaveBeenCalledOnceWith({
        title: 'Practice PDF',
        examType: 'FOREST_BHARTI',
        fileKey: 'pdf-key',
        priceTier: tier
      });
    });
  }
});
