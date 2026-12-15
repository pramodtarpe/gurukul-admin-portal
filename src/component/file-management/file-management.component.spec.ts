import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { CommunicationService } from '../../service/communication/communication.service';
import { FileManagementComponent } from './file-management.component';

describe('FileManagementComponent', () => {
  let fixture: ComponentFixture<FileManagementComponent>;

  beforeEach(async () => {
    const communication = jasmine.createSpyObj<CommunicationService>('CommunicationService', ['getAllPdfs']);
    communication.getAllPdfs.and.returnValue(of({
      items: [
        { pdfId: 'pdf-1', title: 'Legacy PDF', examType: 'FOREST_BHARTI' },
        { pdfId: 'pdf-2', title: 'Free PDF', examType: 'FOREST_BHARTI', priceInPaise: 0 },
        { pdfId: 'pdf-3', title: 'Tier PDF', examType: 'FOREST_BHARTI', priceInPaise: 1000 },
        { pdfId: 'pdf-4', title: 'Legacy Paid PDF', examType: 'FOREST_BHARTI', priceInPaise: 1250 }
      ]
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
    fixture.detectChanges();
  });

  it('displays the stored PDF price without offering an edit action', () => {
    const prices: NodeListOf<HTMLElement> = fixture.nativeElement.querySelectorAll('.pdf-price strong');
    expect(Array.from(prices, price => price.textContent?.trim())).toEqual([
      'Free', 'Free', 'Basic (Rs. 10)', 'Basic (Rs. 10)'
    ]);
    expect(fixture.nativeElement.querySelector('.pdf-list-wrapper select, .pdf-list-wrapper .save-price-btn')).toBeNull();
  });
});
