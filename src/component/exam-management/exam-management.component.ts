import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { ContentCategory, resolveContentCategory } from '../../app/models/content-category';
import { CommunicationService } from '../../service/communication/communication.service';
import { RouterLink, ActivatedRoute, Router } from '@angular/router';
import { ConfirmDialogComponent } from '../confirm-dialog/confirm-dialog.component';
import { NotificationService } from '../../service/notification.service';
import { UserAttemptsComponent } from '../user-attempts/user-attempts.component';
import { ManagementListComponent } from '../management-list/management-list.component';
import { CreatedTimeComponent } from '../management-list/created-time.component';
import { PriceBadgeComponent } from '../management-list/price-badge.component';

interface ExamSummary {
  examId: string;
  examType: ContentCategory;
  title: string;
  examCreatedDate?: number;
  totalQuestions?: number;
  timeLimitMinutes?: number;
  priceTier?: string | null;
  priceInPaise?: number | null;
  price?: number | null;
}

@Component({
  selector: 'ga-exam-management',
  standalone: true,
  imports: [
    ManagementListComponent,
    CreatedTimeComponent,
    PriceBadgeComponent,
    RouterLink,
    ConfirmDialogComponent,
    UserAttemptsComponent
  ],
  providers: [CommunicationService],
  templateUrl: './exam-management.component.html',
  styleUrl: './exam-management.component.scss'
})
export class ExamManagementComponent implements OnInit {
  selectedExamType: ContentCategory = 'FREE';
  examData: ExamSummary[] = [];
  isLoading: boolean = false;
  loadFailed = false;
  private readonly destroyRef = inject(DestroyRef);
  private examListRequest?: Subscription;

  currentCursor: string | null = null;
  nextCursor: string | null = null;
  cursorHistory: string[] = [];

  selectedExamForAttempts: ExamSummary | null = null;
  hasDraft: boolean = false;
  showDraftWarningDialog: boolean = false;

  constructor(
    private communicationService: CommunicationService,
    private route: ActivatedRoute,
    private router: Router,
    private notificationService: NotificationService
  ) { }

  ngOnInit() {
    this.checkDraftExists();
    this.route.queryParams.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.onExamTypeChange(resolveContentCategory(params['type']));
    });
  }

  onCreateNewExamClick(): void {
    if (this.hasDraft) {
      // Pause and show the warning dialog
      this.showDraftWarningDialog = true;
    } else {
      // No draft exists, proceed straight to a fresh form
      this.router.navigate(['/create-exam'], { queryParams: { loadDraft: 'false' } });
    }
  }
  onConfirmDraftDelete(): void {
    this.showDraftWarningDialog = false;
    // User explicitly agreed to delete the draft and start fresh
    this.router.navigate(['/create-exam'], { queryParams: { loadDraft: 'false' } });
  }
  onCancelDraftDelete(): void {
    this.showDraftWarningDialog = false;
  }

  checkDraftExists(): void {
    try {
      const request = indexedDB.open('GurukulAdminDB', 1);
      request.onsuccess = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('examDrafts')) {
          this.hasDraft = false;
          return;
        }
        const tx = db.transaction('examDrafts', 'readonly');
        const getReq = tx.objectStore('examDrafts').get('exam-draft-create');
        getReq.onsuccess = () => {
          this.hasDraft = !!getReq.result;
        };
      };
    } catch (e) {
      console.error('Failed to check IndexedDB for drafts', e);
    }
  }

  onExamTypeChange(type: ContentCategory) {
    this.selectedExamType = type;
    this.examData = [];
    this.cursorHistory = [];
    this.currentCursor = null;
    this.nextCursor = null;
    this.loadExams(this.selectedExamType);
  }

  loadExams(type: ContentCategory, cursor?: string | null) {
    this.examListRequest?.unsubscribe();
    this.isLoading = true;
    this.loadFailed = false;
    this.currentCursor = cursor ?? null;
    this.examListRequest = this.communicationService.getAllExams(type, cursor || undefined)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          const items: ExamSummary[] = Array.isArray(response) ? response : response?.items ?? [];
          this.examData = items.filter(exam => exam.examType === type);
          this.nextCursor = response?.lastEvaluatedKey || null;
          this.isLoading = false;
        },
        error: (error) => {
          console.error('Error fetching exam data:', error);
          this.isLoading = false;
          this.loadFailed = true;
        }
      });
  }

  loadNextPage() {
    if (this.nextCursor) {
      this.cursorHistory.push(this.currentCursor || '');
      this.loadExams(this.selectedExamType, this.nextCursor);
    }
  }

  loadPreviousPage() {
    if (this.cursorHistory.length > 0) {
      const prevCursor = this.cursorHistory.pop();
      this.loadExams(this.selectedExamType, prevCursor === '' ? null : prevCursor);
    }
  }

  showConfirmDialog = false;
  examToDelete: ExamSummary | null = null;

  deleteExam(exam: ExamSummary): void {
    this.examToDelete = exam;
    this.showConfirmDialog = true;
  }

  onConfirmDelete(): void {
    if (!this.examToDelete) return;

    const title = this.examToDelete.title;
    const id = this.examToDelete.examId;
    this.showConfirmDialog = false;

    this.isLoading = true;

    this.communicationService.deleteExam(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.notificationService.showSuccess(`Successfully deleted the exam: ${title}`);
        this.loadExams(this.selectedExamType, this.currentCursor);
      },
      error: (error) => {
        console.error('Error deleting exam:', error);
        this.notificationService.showError(`Failed to delete the exam: ${title}. Please try again later.`);
        this.isLoading = false;
      }
    });

    this.examToDelete = null;
  }

  onCancelDelete(): void {
    this.showConfirmDialog = false;
    this.examToDelete = null;
  }
}
