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

  it('sends the selected Tier_basic price in paise when confirming the upload', async () => {
    await fixture.whenStable();
    const priceSelect: HTMLSelectElement = fixture.nativeElement.querySelector('#upload-price-tier');
    expect(priceSelect.selectedOptions[0].text).toBe('FREE');
    priceSelect.selectedIndex = 1;
    priceSelect.dispatchEvent(new Event('change'));
    component.pdfTitle = 'Practice PDF';
    component.selectedFile = new File(['%PDF-'], 'practice.pdf', { type: 'application/pdf' });

    component.onUpload();

    expect(communication.confirmPdfUpload).toHaveBeenCalledOnceWith({
      title: 'Practice PDF',
      examType: 'FOREST_BHARTI',
      fileKey: 'pdf-key',
      priceInPaise: 1000
    });
  });
});
