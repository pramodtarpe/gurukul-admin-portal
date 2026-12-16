import { Component, OnInit, ViewChild } from '@angular/core';
import { CommunicationService } from '../../service/communication/communication.service';
import { ActivatedRoute, Router } from '@angular/router';
import { switchMap } from 'rxjs/operators';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { NotificationBannerComponent } from '../notification-banner/notification-banner.component';
import { CONTENT_CATEGORIES, ContentCategory, resolveContentCategory } from '../../app/models/content-category';
import { PRICE_TIERS, PriceTier } from '../../app/models/price-tier';

@Component({
  selector: 'ga-upload-file',
  standalone: true,
  imports: [FormsModule, CommonModule, NotificationBannerComponent],
  templateUrl: './upload-file.component.html',
  styleUrls: ['./upload-file.component.scss']
})
export class UploadFileComponent implements OnInit {
  @ViewChild(NotificationBannerComponent) banner!: NotificationBannerComponent;

  selectedFile: File | null = null;
  readonly pdfTypes = CONTENT_CATEGORIES;
  readonly priceTiers = PRICE_TIERS;
  selectedExamType: ContentCategory = 'FREE';
  priceTier: PriceTier = 'FREE';
  pdfTitle: string = '';
  isUploading: boolean = false;

  constructor(
    private communicationService: CommunicationService,
    private router: Router,
    private route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    this.selectedExamType = resolveContentCategory(this.route.snapshot.queryParamMap.get('type'));
  }

  onFileSelected(event: any) {
    const file: File = event.target.files[0];
    if (file && file.type === 'application/pdf') {
      this.selectedFile = file;
    } else {
      this.banner.showError('Please select a valid PDF file.', 3000);
      this.selectedFile = null;
    }
  }

  onUpload() {
    const file = this.selectedFile;
    const title = this.pdfTitle;
    const examType = this.selectedExamType;
    const priceTier = this.priceTier;
    if (!file || !title) {
      this.banner.showError('Please fill all required fields and select a file.', 3000);
      return;
    }

    this.isUploading = true;

    const urlPayload = {
      fileName: file.name,
      examType,
      contentType: file.type
    };

    let currentFileKey = '';

    // Execute the 3-step S3 upload chain
    this.communicationService.generatePdfPresignedUrl(urlPayload)
      .pipe(
        switchMap((urlResponse: any) => {
          const s3UploadUrl = urlResponse.uploadUrl || urlResponse.url || urlResponse.presignedUrl; 
          currentFileKey = urlResponse.fileKey;

          return this.communicationService.uploadFileToS3(s3UploadUrl, file);
        }),
        switchMap(() => {
          const confirmPayload = {
            title,
            examType,
            fileKey: currentFileKey,
            priceTier
          };
          return this.communicationService.confirmPdfUpload(confirmPayload);
        })
      )
      .subscribe({
        next: () => {
          this.isUploading = false;
          this.banner.show('File uploaded successfully!', 3000);
          setTimeout(() => this.goToFileList(examType), 1500);
        },
        error: (error) => {
          this.isUploading = false;
          console.error('Upload sequence failed', error);
          this.banner.showError('Upload failed. Please try again.', 4000);
        }
      });
  }

  cancelUpload() {
    this.goToFileList(resolveContentCategory(this.route.snapshot.queryParamMap.get('type')));
  }

  private goToFileList(type: ContentCategory): void {
    this.router.navigate(['/file'], { queryParams: { type: type === 'FREE' ? null : type } });
  }

  onBannerClosed(): void {
    // Banner dismissed - no additional action needed
  }
}
