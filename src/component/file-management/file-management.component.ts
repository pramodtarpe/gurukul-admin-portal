import { Component, DestroyRef, OnInit, ViewChild, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommunicationService } from '../../service/communication/communication.service';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { RouterLink, ActivatedRoute } from '@angular/router';
import { ConfirmDialogComponent } from '../confirm-dialog/confirm-dialog.component';
import { NotificationBannerComponent } from '../notification-banner/notification-banner.component';
import { Subscription } from 'rxjs';
import {
  ExclusiveEntitlementDialogComponent,
  ExclusiveEntitlementResource
} from '../exclusive-entitlement-dialog/exclusive-entitlement-dialog.component';
import { PDF_TYPE_OPTIONS, PdfType, resolvePdfType } from './pdf-types';
import { getPriceTierLabel } from '../../app/models/price-tier';

interface PdfSummary {
  pdfId: string;
  title: string;
  examType?: PdfType;
  createdDate?: number;
  fileUrl?: string | null;
  priceInPaise?: number | null;
}

@Component({
  selector: 'ga-file-management',
  standalone: true,
  imports: [
    FormsModule, CommonModule, RouterLink, ConfirmDialogComponent, NotificationBannerComponent,
    ExclusiveEntitlementDialogComponent
  ],
  providers: [ CommunicationService ],
  templateUrl: './file-management.component.html',
  styleUrl: './file-management.component.scss'
})
export class FileManagementComponent implements OnInit {
  @ViewChild(NotificationBannerComponent) banner!: NotificationBannerComponent;

  readonly pdfTypes = PDF_TYPE_OPTIONS;
  readonly getPriceTierLabel = getPriceTierLabel;
  selectedExamType: PdfType = 'FREE';

  pdfData: PdfSummary[] = [];
  isLoading: boolean = false;
  selectedPdfForEntitlement: ExclusiveEntitlementResource | null = null;

  private readonly destroyRef = inject(DestroyRef);
  private pdfListRequest?: Subscription;

  // --- Pagination State Architecture ---
  currentCursor: string | null = null;
  nextCursor: string | null = null;
  cursorHistory: string[] = []; // Stack to remember previous pages

  constructor(
    private communicationService: CommunicationService,
    private route: ActivatedRoute
  ) { }

  ngOnInit() {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.selectedExamType = resolvePdfType(params.get('type'));
      this.resetPaginationAndLoad();
    });
  }

  get selectedPdfTypeLabel(): string {
    return this.pdfTypes.find(type => type.value === this.selectedExamType)?.label ?? this.selectedExamType;
  }

  // Triggered when dropdown changes
  onExamTypeChange() {
    this.resetPaginationAndLoad();
  }

  // Resets all tokens before loading a fresh category
  resetPaginationAndLoad() {
    this.pdfData = [];
    this.cursorHistory = [];
    this.currentCursor = null;
    this.nextCursor = null;
    this.loadPdfs(this.selectedExamType);
  }

  loadPdfs(type: PdfType, cursor?: string | null) {
    this.pdfListRequest?.unsubscribe();
    this.isLoading = true;
    this.pdfListRequest = this.communicationService.getAllPdfs(type, cursor || undefined)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.pdfData = response?.items || response || [];
          this.nextCursor = response?.lastEvaluatedKey || null;
          this.currentCursor = cursor || null;
          this.isLoading = false;
        },
        error: (error) => {
          console.error('Error fetching PDF data:', error);
          this.isLoading = false;
          this.banner.showError('Failed to load PDFs. Please try again.', 4000);
        }
      });
  }

  // --- Pagination Triggers ---
  loadNextPage() {
    if (this.nextCursor) {
      // Save the current page cursor to history before moving forward
      this.cursorHistory.push(this.currentCursor || '');
      this.loadPdfs(this.selectedExamType, this.nextCursor);
    }
  }

  loadPreviousPage() {
    if (this.cursorHistory.length > 0) {
      // Pop the last visited cursor from the history stack
      const prevCursor = this.cursorHistory.pop();
      this.loadPdfs(this.selectedExamType, prevCursor === '' ? null : prevCursor);
    }
  }

  hasPdfs(): boolean {
    return this.pdfData && this.pdfData.length > 0;
  }

  isExclusivePdf(pdf: PdfSummary): boolean {
    // Older list responses omit examType; the selected list is already scoped by type.
    return this.selectedExamType === 'EXCLUSIVE_PDF' && (!pdf.examType || pdf.examType === 'EXCLUSIVE_PDF');
  }

  openEntitlementDialog(pdf: PdfSummary): void {
    if (pdf.pdfId && this.isExclusivePdf(pdf)) {
      this.selectedPdfForEntitlement = { id: pdf.pdfId, title: pdf.title, type: 'EXCLUSIVE_PDF' };
    }
  }

  previewExclusivePdf(pdf: PdfSummary): void {
    if (!pdf.pdfId || !this.isExclusivePdf(pdf)) {
      return;
    }

    // Open during the click so the signed preview is not blocked as a popup.
    const preview = window.open('about:blank', '_blank');
    if (!preview) {
      this.banner.showError('Allow pop-ups to preview this PDF.', 4000);
      return;
    }
    preview.opener = null;

    const showPreviewError = () => {
      preview.close();
      this.banner.showError('Could not open the PDF preview. Please try again.', 4000);
    };
    this.communicationService.getExclusivePdfAccess(pdf.pdfId).subscribe({
      next: (response) => {
        const url = response?.url;
        if (typeof url !== 'string' || !url.startsWith('https://')) {
          showPreviewError();
        } else if (!preview.closed) {
          preview.location.replace(url);
        }
      },
      error: showPreviewError
    });
  }

  // --- Delete Confirmation Dialog State ---
  showConfirmDialog = false;
  pdfToDelete: Pick<PdfSummary, 'pdfId' | 'title'> | null = null;

  deletePdf(pdfId: string): void {
    if (!pdfId) {
      this.banner.showError('Missing PDF ID. Please refresh and try again.', 3000);
      return;
    }

    const pdf = this.pdfData.find(p => p.pdfId === pdfId);
    this.pdfToDelete = pdf || { title: 'Unknown File', pdfId };
    this.showConfirmDialog = true;
  }

  onConfirmDelete(): void {
    if (!this.pdfToDelete) return;

    const id = this.pdfToDelete.pdfId;
    this.showConfirmDialog = false;
    
    this.isLoading = true; 

    this.communicationService.deletePdf(id).subscribe({
      next: () => {
        // Refresh the current page view cleanly
        this.loadPdfs(this.selectedExamType, this.currentCursor); 
        this.banner.show('PDF deleted successfully!', 3000);
      },
      error: (error) => {
        console.error('Error deleting PDF:', error);
        this.isLoading = false;
        this.banner.showError('Failed to delete the PDF. Please try again.', 4000);
      }
    });

    this.pdfToDelete = null;
  }

  onCancelDelete(): void {
    this.showConfirmDialog = false;
    this.pdfToDelete = null;
  }

  onBannerClosed(): void {
    // Banner dismissed - no additional action needed
  }
}
