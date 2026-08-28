import {
  AfterViewInit,
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  OnDestroy,
  OnInit,
  Output,
  ViewChild
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import {
  CommunicationService,
  ExclusiveEntitlementRequest,
  UserEntitlement
} from '../../service/communication/communication.service';
import { NotificationService } from '../../service/notification.service';
import { FileExportService } from '../../service/file-export.service';

interface ExclusiveExamSummary {
  examId: string;
  title: string;
  examType?: string;
}

export interface ParsedEntitlementEmails {
  emails: string[];
  invalidEmails: string[];
  duplicateCount: number;
}

type EntitlementInputMethod = 'csv' | 'manual';

@Component({
  selector: 'ga-exclusive-entitlement-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './exclusive-entitlement-dialog.component.html',
  styleUrl: './exclusive-entitlement-dialog.component.scss'
})
export class ExclusiveEntitlementDialogComponent implements OnInit, AfterViewInit, OnDestroy {
  @Input({ required: true }) exam!: ExclusiveExamSummary;
  @Output() close = new EventEmitter<void>();
  @Output() granted = new EventEmitter<number>();

  @ViewChild('csvFileInput') csvFileInput?: ElementRef<HTMLInputElement>;
  @ViewChild('manualEmailsInput') manualEmailsInput?: ElementRef<HTMLTextAreaElement>;

  readonly resourceTypes: ExclusiveEntitlementRequest['resourceType'][] = ['EXCLUSIVE_EXAM'];
  readonly transactionPrefixes: ExclusiveEntitlementRequest['transactionPrefix'][] = [
    'ADMIN_GRANTED_EXCLUSIVE_EXAM'
  ];

  selectedResourceType: ExclusiveEntitlementRequest['resourceType'] = 'EXCLUSIVE_EXAM';
  selectedTransactionPrefix: ExclusiveEntitlementRequest['transactionPrefix'] =
    'ADMIN_GRANTED_EXCLUSIVE_EXAM';

  selectedFile: File | null = null;
  inputMethod: EntitlementInputMethod = 'csv';
  manualEmailInput = '';
  emails: string[] = [];
  invalidEmails: string[] = [];
  failedEmails: string[] = [];
  duplicateCount = 0;
  fileError = '';
  submitError = '';
  isReadingFile = false;
  isGranting = false;

  private previouslyFocusedElement: HTMLElement | null = null;
  private previousBodyOverflow = '';
  private fileReadSequence = 0;
  private hasRestoredPageState = false;
  private csvEmails: string[] = [];
  private csvInvalidEmails: string[] = [];
  private csvDuplicateCount = 0;
  private csvError = '';

  constructor(
    private communicationService: CommunicationService,
    private notificationService: NotificationService,
    private fileExportService: FileExportService
  ) { }

  ngOnInit(): void {
    this.previouslyFocusedElement = document.activeElement as HTMLElement | null;
    this.previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }

  ngAfterViewInit(): void {
    setTimeout(() => this.csvFileInput?.nativeElement.focus());
  }

  ngOnDestroy(): void {
    this.restorePageState();
  }

  get canConfirm(): boolean {
    return Boolean(
      this.exam?.examId &&
      this.emails.length > 0 &&
      this.invalidEmails.length === 0 &&
      !this.fileError &&
      !this.isReadingFile &&
      !this.isGranting
    );
  }

  get invalidEmailPreview(): string {
    const preview = this.invalidEmails.slice(0, 5).join(', ');
    const remainingCount = this.invalidEmails.length - 5;
    return remainingCount > 0 ? `${preview} and ${remainingCount} more` : preview;
  }

  get failedEmailsCsvFilename(): string {
    const safeResourceId = this.exam.examId.replace(/[\/\\?%*:|"<>]/g, '_');
    return `failed_${safeResourceId}.csv`;
  }

  get confirmButtonLabel(): string {
    if (this.isGranting) {
      return 'Granting entitlements...';
    }

    if (this.failedEmails.length > 0) {
      return `Retry ${this.failedEmails.length} failed`;
    }

    return 'Confirm & Grant';
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    this.closeDialog();
  }

  setInputMethod(method: EntitlementInputMethod): void {
    if (this.isGranting || this.isReadingFile || this.inputMethod === method) {
      return;
    }

    this.inputMethod = method;
    this.failedEmails = [];
    this.submitError = '';

    if (method === 'csv') {
      this.restoreCsvResults();
    } else {
      this.updateManualEmails(this.manualEmailInput);
    }

    setTimeout(() => {
      if (method === 'csv') {
        this.csvFileInput?.nativeElement.focus();
      } else {
        this.manualEmailsInput?.nativeElement.focus();
      }
    });
  }

  updateManualEmails(value: string): void {
    this.manualEmailInput = value;
    this.failedEmails = [];
    this.submitError = '';

    const parsed = this.parseEmailsFromCsv(value);
    this.applyParsedResults(parsed);

    if (!value.trim()) {
      this.fileError = '';
    } else if (this.invalidEmails.length > 0) {
      this.fileError = `Fix or remove ${this.invalidEmails.length} invalid email ${
        this.invalidEmails.length === 1 ? 'address' : 'addresses'
      } before confirming.`;
    } else if (this.emails.length === 0) {
      this.fileError = 'Enter at least one valid email address.';
    }
  }

  async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.item(0) ?? null;
    const readSequence = ++this.fileReadSequence;

    this.resetFileResults();
    this.selectedFile = file;

    if (!file) {
      return;
    }

    if (!file.name.toLowerCase().endsWith('.csv')) {
      this.fileError = 'Please select a valid .csv file.';
      this.selectedFile = null;
      this.saveCsvResults();
      input.value = '';
      return;
    }

    this.isReadingFile = true;

    try {
      const contents = await this.readFileAsText(file);
      if (readSequence !== this.fileReadSequence) {
        return;
      }

      const parsed = this.parseEmailsFromCsv(contents);
      this.applyParsedResults(parsed);

      if (this.invalidEmails.length > 0) {
        this.fileError = `Fix or remove ${this.invalidEmails.length} invalid email ${
          this.invalidEmails.length === 1 ? 'address' : 'addresses'
        } before confirming.`;
      } else if (this.emails.length === 0) {
        this.fileError = 'The CSV file does not contain any email addresses.';
      }

      this.saveCsvResults();
    } catch (error) {
      console.error('Failed to read entitlement CSV:', error);
      this.fileError = 'The CSV file could not be read. Please try another file.';
      this.selectedFile = null;
      this.saveCsvResults();
    } finally {
      if (readSequence === this.fileReadSequence) {
        this.isReadingFile = false;
      }
      // Allow the same file to be selected again after it is corrected.
      input.value = '';
    }
  }

  parseEmailsFromCsv(contents: string): ParsedEntitlementEmails {
    const values = contents
      .replace(/^\uFEFF/, '')
      .split(/[,;\r\n]+/)
      .map(value => this.normalizeCsvValue(value))
      .filter(value => value.length > 0);

    const emails: string[] = [];
    const invalidEmails: string[] = [];
    const seenEmails = new Set<string>();
    const seenInvalidEmails = new Set<string>();
    let duplicateCount = 0;

    for (const value of values) {
      if (!this.isValidEmail(value)) {
        if (!seenInvalidEmails.has(value)) {
          invalidEmails.push(value);
          seenInvalidEmails.add(value);
        }
        continue;
      }

      if (seenEmails.has(value)) {
        duplicateCount += 1;
        continue;
      }

      seenEmails.add(value);
      emails.push(value);
    }

    return { emails, invalidEmails, duplicateCount };
  }

  confirmGrant(): void {
    if (!this.canConfirm) {
      return;
    }

    const attemptedEmails = [...this.emails];
    const payload: ExclusiveEntitlementRequest = {
      emails: attemptedEmails,
      resourceId: this.exam.examId,
      resourceType: this.selectedResourceType,
      transactionPrefix: this.selectedTransactionPrefix
    };

    this.isGranting = true;
    this.submitError = '';

    this.communicationService.grantExclusiveExamEntitlements(payload).subscribe({
      next: (failedEntitlements) => {
        if (Array.isArray(failedEntitlements) && failedEntitlements.length > 0) {
          this.handlePartialFailure(failedEntitlements, attemptedEmails);
          return;
        }

        this.isGranting = false;
        const count = attemptedEmails.length;
        this.notificationService.showSuccess(
          `Entitlements granted to ${count} ${count === 1 ? 'student' : 'students'}.`
        );
        this.granted.emit(count);
        this.close.emit();
      },
      error: (error: HttpErrorResponse) => {
        if (error.status === 503 && Array.isArray(error.error) && error.error.length > 0) {
          this.handlePartialFailure(error.error as UserEntitlement[], attemptedEmails);
          return;
        }

        this.isGranting = false;
        this.submitError = error.status === 401 || error.status === 403
          ? 'Your admin session is not authorized for this action. Please sign in again.'
          : 'Entitlements could not be granted. Check your connection and try again.';
        this.notificationService.showError(this.submitError);
      }
    });
  }

  downloadFailedEmailsCsv(): void {
    if (this.failedEmails.length === 0) {
      return;
    }

    this.fileExportService.downloadCsvFile(this.failedEmails, this.failedEmailsCsvFilename);
  }

  closeDialog(): void {
    if (this.isGranting) {
      return;
    }

    this.fileReadSequence += 1;
    this.restorePageState();
    this.close.emit();
  }

  private handlePartialFailure(
    failedEntitlements: UserEntitlement[],
    attemptedEmails: string[]
  ): void {
    const attemptedSet = new Set(attemptedEmails);
    const failedEmails = Array.from(new Set(
      failedEntitlements
        .map(entitlement => entitlement?.email?.trim().toLowerCase())
        .filter((email): email is string => Boolean(email) && attemptedSet.has(email))
    ));

    this.isGranting = false;

    if (failedEmails.length === 0) {
      this.submitError = 'The server reported a partial failure but did not identify the affected emails.';
      this.notificationService.showError(this.submitError);
      return;
    }

    const grantedCount = Math.max(attemptedEmails.length - failedEmails.length, 0);
    this.failedEmails = failedEmails;
    this.emails = failedEmails;
    this.invalidEmails = [];
    this.duplicateCount = 0;
    this.fileError = '';

    if (this.inputMethod === 'manual') {
      this.manualEmailInput = failedEmails.join('\n');
    } else {
      this.saveCsvResults();
    }

    this.submitError = grantedCount > 0
      ? `${grantedCount} ${grantedCount === 1 ? 'entitlement was' : 'entitlements were'} granted, but ${
          failedEmails.length
        } failed. Confirm again to retry only the failed emails.`
      : `All ${failedEmails.length} entitlements failed. Confirm again to retry.`;
    this.notificationService.showError(this.submitError, 6000);
  }

  private normalizeCsvValue(value: string): string {
    let normalized = value.trim();

    if (normalized.startsWith('"') && normalized.endsWith('"') && normalized.length >= 2) {
      normalized = normalized.slice(1, -1).replace(/""/g, '"').trim();
    }

    return normalized.toLowerCase();
  }

  private isValidEmail(value: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  }

  private readFileAsText(file: File): Promise<string> {
    if (typeof file.text === 'function') {
      return file.text();
    }

    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(reader.error ?? new Error('Unable to read file'));
      reader.readAsText(file);
    });
  }

  private resetFileResults(): void {
    this.emails = [];
    this.invalidEmails = [];
    this.failedEmails = [];
    this.duplicateCount = 0;
    this.fileError = '';
    this.submitError = '';
    this.csvEmails = [];
    this.csvInvalidEmails = [];
    this.csvDuplicateCount = 0;
    this.csvError = '';
  }

  private applyParsedResults(parsed: ParsedEntitlementEmails): void {
    this.emails = parsed.emails;
    this.invalidEmails = parsed.invalidEmails;
    this.duplicateCount = parsed.duplicateCount;
    this.fileError = '';
  }

  private saveCsvResults(): void {
    this.csvEmails = [...this.emails];
    this.csvInvalidEmails = [...this.invalidEmails];
    this.csvDuplicateCount = this.duplicateCount;
    this.csvError = this.fileError;
  }

  private restoreCsvResults(): void {
    this.emails = [...this.csvEmails];
    this.invalidEmails = [...this.csvInvalidEmails];
    this.duplicateCount = this.csvDuplicateCount;
    this.fileError = this.csvError;
  }

  private restorePageState(): void {
    if (this.hasRestoredPageState) {
      return;
    }

    this.hasRestoredPageState = true;
    document.body.style.overflow = this.previousBodyOverflow;
    const focusTarget = this.previouslyFocusedElement;
    if (focusTarget?.isConnected) {
      setTimeout(() => focusTarget.focus());
    }
  }
}
