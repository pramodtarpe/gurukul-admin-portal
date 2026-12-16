import { Component, DestroyRef, OnInit, ViewChild, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommunicationService } from '../../service/communication/communication.service';
import { RouterLink, ActivatedRoute } from '@angular/router';
import { ConfirmDialogComponent } from '../confirm-dialog/confirm-dialog.component';
import { NotificationBannerComponent } from '../notification-banner/notification-banner.component';
import { Subscription } from 'rxjs';
import { ContentCategory, resolveContentCategory } from '../../app/models/content-category';
import { getPriceTierLabel, resolvePriceTier } from '../../app/models/price-tier';
import { ManagementListComponent } from '../management-list/management-list.component';
import { CreatedTimeComponent } from '../management-list/created-time.component';

interface PdfSummary {
  pdfId: string;
  title: string;
  examType?: ContentCategory;
  createdDate?: number;
  fileUrl?: string | null;
  priceInPaise?: number | null;
  priceTier?: string | null;
}

@Component({
  selector: 'ga-file-management',
  standalone: true,
  imports: [
    RouterLink, ConfirmDialogComponent, NotificationBannerComponent, ManagementListComponent, CreatedTimeComponent
  ],
  providers: [CommunicationService],
  templateUrl: './file-management.component.html',
  styleUrl: './file-management.component.scss'
})
export class FileManagementComponent implements OnInit {
  @ViewChild(NotificationBannerComponent) banner!: NotificationBannerComponent;

  readonly getPriceTierLabel = getPriceTierLabel;
  readonly resolvePriceTier = resolvePriceTier;
  selectedExamType: ContentCategory = 'FREE';

  pdfData: PdfSummary[] = [];
  isLoading: boolean = false;
  loadFailed = false;

  private readonly destroyRef = inject(DestroyRef);
  private pdfListRequest?: Subscription;

  currentCursor: string | null = null;
  nextCursor: string | null = null;
  cursorHistory: string[] = [];

  constructor(
    private communicationService: CommunicationService,
    private route: ActivatedRoute
  ) { }

  ngOnInit() {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.onExamTypeChange(resolveContentCategory(params.get('type')));
    });
  }

  onExamTypeChange(type: ContentCategory) {
    this.selectedExamType = type;
    this.pdfData = [];
    this.cursorHistory = [];
    this.currentCursor = null;
    this.nextCursor = null;
    this.loadPdfs(this.selectedExamType);
  }

  loadPdfs(type: ContentCategory, cursor?: string | null) {
    this.pdfListRequest?.unsubscribe();
    this.isLoading = true;
    this.loadFailed = false;
    this.currentCursor = cursor ?? null;
    this.pdfListRequest = this.communicationService.getAllPdfs(type, cursor || undefined)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.pdfData = Array.isArray(response) ? response : response?.items ?? [];
          this.nextCursor = response?.lastEvaluatedKey || null;
          this.isLoading = false;
        },
        error: (error) => {
          console.error('Error fetching PDF data:', error);
          this.isLoading = false;
          this.loadFailed = true;
        }
      });
  }

  loadNextPage() {
    if (this.nextCursor) {
      this.cursorHistory.push(this.currentCursor || '');
      this.loadPdfs(this.selectedExamType, this.nextCursor);
    }
  }

  loadPreviousPage() {
    if (this.cursorHistory.length > 0) {
      const prevCursor = this.cursorHistory.pop();
      this.loadPdfs(this.selectedExamType, prevCursor === '' ? null : prevCursor);
    }
  }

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

    this.communicationService.deletePdf(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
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
}
