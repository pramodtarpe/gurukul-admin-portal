import { CommonModule } from '@angular/common';
import {
  AfterViewInit, Component, DestroyRef, ElementRef, EventEmitter, inject, Input,
  OnDestroy, OnInit, Output, ViewChild
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { CONTENT_CATEGORIES } from '../../app/models/content-category';
import { environment } from '../../environments/environment';
import { CommunicationService } from '../../service/communication/communication.service';
import { MathRenderComponent } from '../math-render/math-render.component';

interface Attempt {
  email: string;
  score: number;
  correctCount: number;
  totalQuestions: number;
  lastAttemptDate?: number;
}

interface Profile {
  name?: string;
  email?: string;
  phoneNumber?: string;
  profilePictureUrl?: string | null;
  accountCreatedDate?: number;
}

type Answer = number | number[] | null | undefined;

interface Question {
  text?: string;
  diagramUrl?: string;
  options?: string[];
  correctAnswersIndex?: Answer;
  selectedAnswerIndex?: Answer;
}

interface AttemptDetail extends Attempt {
  examTitle?: string;
  examType?: string;
  wrongCount: number;
  unattemptedCount: number;
  sections?: { sectionTitle?: string; questions?: Question[] }[];
}

const verdicts = {
  correct: { label: 'Correct', icon: 'ph-check-circle' },
  incorrect: { label: 'Incorrect', icon: 'ph-x-circle' },
  unattempted: { label: 'Unanswered', icon: 'ph-minus-circle' },
  unmapped: { label: 'Unmapped', icon: 'ph-info' }
};

interface ReviewQuestion {
  index: number;
  number: number;
  section: string;
  text: string;
  diagramUrl?: string;
  diagramFailed?: boolean;
  verdict: keyof typeof verdicts;
  options: { letter: string; text: string; selected: boolean; correct: boolean }[];
}

function asIndices(answer: Answer): number[] {
  if (answer == null) return [];
  return Array.isArray(answer) ? answer : [answer];
}

function formatMath(text?: string): string {
  return text?.replace(/\$\$/g, '$') ?? '';
}

function reviewQuestion(question: Question, section: string, number: number, index: number): ReviewQuestion {
  const correct = asIndices(question.correctAnswersIndex);
  const selected = asIndices(question.selectedAnswerIndex);
  const matches = correct.length === selected.length && correct.every(value => selected.includes(value));
  const diagram = question.diagramUrl;
  return {
    index, number, section,
    text: formatMath(question.text),
    diagramUrl: diagram && !diagram.startsWith('http') ? environment.apiBase + diagram : diagram,
    verdict: !correct.length ? 'unmapped' : !selected.length ? 'unattempted' : matches ? 'correct' : 'incorrect',
    options: (question.options ?? []).map((option, i) => ({
      letter: String.fromCharCode(65 + i),
      text: formatMath(option),
      selected: selected.includes(i),
      correct: correct.includes(i)
    }))
  };
}

@Component({
  selector: 'ga-user-attempts',
  standalone: true,
  imports: [CommonModule, MathRenderComponent],
  templateUrl: './user-attempts.component.html',
  styleUrl: './user-attempts.component.scss'
})
export class UserAttemptsComponent implements OnInit, AfterViewInit, OnDestroy {
  @Input() examId!: string;
  @Input() examTitle!: string;
  @Output() close = new EventEmitter<void>();

  @ViewChild('listDialog') private listDialog!: ElementRef<HTMLDialogElement>;
  @ViewChild('detailDialog') private detailDialog!: ElementRef<HTMLDialogElement>;
  @ViewChild('listBody') private listBody?: ElementRef<HTMLElement>;
  @ViewChild('questionBody') private questionBody?: ElementRef<HTMLElement>;
  @ViewChild('directoryToggle') private directoryToggle?: ElementRef<HTMLButtonElement>;

  private readonly communicationService = inject(CommunicationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly previousOverflow = document.documentElement.style.overflow;
  private readonly previousBodyOverflow = document.body.style.overflow;

  attempts: Attempt[] = [];
  visibleAttempts: Attempt[] = [];
  search = '';
  isLoading = false;
  listFailed = false;
  currentCursor: string | null = null;
  nextCursor: string | null = null;
  cursorHistory: (string | null)[] = [];
  pageDirection: 'next' | 'previous' | null = null;

  private readonly profileCache = new Map<string, Profile>();
  private profileRequest?: Subscription;
  private hoverTimeout?: ReturnType<typeof setTimeout>;
  hoveredEmail: string | null = null;
  profile?: Profile;
  profileFailed = false;
  profilePosition = { x: 0, y: 0, above: false };

  private detailRequest?: Subscription;
  selectedAttemptEmail: string | null = null;
  detailModalLoading = false;
  attemptDetail: AttemptDetail | null = null;
  categoryLabel = '';
  readonly verdicts = verdicts;
  sections: { title: string; questions: ReviewQuestion[] }[] = [];
  questions: ReviewQuestion[] = [];
  activeQuestionIndex = 0;
  directoryOpen = false;

  ngOnInit(): void {
    this.loadAttempts(null);
  }

  ngAfterViewInit(): void {
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    this.listDialog.nativeElement.showModal();
  }

  ngOnDestroy(): void {
    this.hideProfile();
    this.detailDialog?.nativeElement.close();
    this.listDialog?.nativeElement.close();
    document.documentElement.style.overflow = this.previousOverflow;
    document.body.style.overflow = this.previousBodyOverflow;
  }

  closeModal(): void {
    this.listDialog.nativeElement.close();
    this.close.emit();
  }

  cancelList(event: Event): void {
    event.preventDefault();
    if (this.hoveredEmail) this.hideProfile();
    else this.closeModal();
  }

  loadAttempts(cursor: string | null): void {
    this.hideProfile();
    this.isLoading = true;
    this.listFailed = false;
    this.currentCursor = cursor;
    this.search = '';
    this.communicationService.getExamAttempts(this.examId, cursor ?? undefined)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: response => {
          this.attempts = response?.items ?? [];
          this.visibleAttempts = this.attempts;
          this.nextCursor = response?.lastEvaluatedKey || null;
          this.isLoading = false;
          this.listBody?.nativeElement.scrollTo(0, 0);
        },
        error: error => {
          console.error('Error fetching attempts:', error);
          this.isLoading = false;
          this.listFailed = true;
        }
      });
  }

  loadNextPage(): void {
    if (!this.nextCursor || this.isLoading || this.listFailed) return;
    this.pageDirection = 'next';
    this.cursorHistory.push(this.currentCursor);
    this.loadAttempts(this.nextCursor);
  }

  loadPreviousPage(): void {
    if (!this.cursorHistory.length || this.isLoading) return;
    this.pageDirection = 'previous';
    this.loadAttempts(this.cursorHistory.pop() ?? null);
  }

  filterAttempts(search: string): void {
    this.hideProfile();
    this.search = search;
    const term = search.trim().toLowerCase();
    this.visibleAttempts = this.attempts.filter(attempt => attempt.email.toLowerCase().includes(term));
    this.listBody?.nativeElement.scrollTo(0, 0);
  }

  previewProfile(email: string, trigger: HTMLElement, delay = 350): void {
    if (this.hoveredEmail === email) return;
    this.hideProfile();
    this.hoverTimeout = setTimeout(() => {
      const rect = trigger.getBoundingClientRect();
      const above = rect.bottom > window.innerHeight / 2;
      this.profilePosition = { x: rect.left, y: above ? rect.top - 8 : rect.bottom + 8, above };
      this.hoveredEmail = email;
      this.profile = this.profileCache.get(email);
      if (this.profile) return;
      this.profileRequest = this.communicationService.getUserProfileByEmail(email)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: profile => {
            if (!profile) {
              this.profileFailed = true;
              return;
            }
            this.profileCache.set(email, profile);
            this.profile = profile;
          },
          error: () => this.profileFailed = true
        });
    }, delay);
  }

  hideProfile(): void {
    clearTimeout(this.hoverTimeout);
    this.profileRequest?.unsubscribe();
    this.hoveredEmail = null;
    this.profileFailed = false;
  }

  viewAttemptDetail(email: string): void {
    this.hideProfile();
    this.selectedAttemptEmail = email;
    this.detailDialog.nativeElement.showModal();
    this.loadDetail(email);
  }

  loadDetail(email: string): void {
    this.detailRequest?.unsubscribe();
    this.detailModalLoading = true;
    this.detailRequest = this.communicationService.getExamAttemptByEmail(this.examId, email)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail: AttemptDetail | null) => {
          this.attemptDetail = detail;
          this.detailModalLoading = false;
          this.categoryLabel = CONTENT_CATEGORIES.find(category => category.value === detail?.examType)?.label
            ?? detail?.examType ?? '';
          // Preserve section-local numbering while navigating across empty sections.
          this.questions = [];
          this.sections = (detail?.sections ?? []).map((section, si) => {
            const title = section.sectionTitle || 'Section ' + (si + 1);
            const questions = (section.questions ?? []).map((question, qi) => {
              const item = reviewQuestion(question, title, qi + 1, this.questions.length);
              this.questions.push(item);
              return item;
            });
            return { title, questions };
          }).filter(section => section.questions.length > 0);
          this.activeQuestionIndex = 0;
        },
        error: error => {
          console.error('Error fetching attempt detail:', error);
          this.detailModalLoading = false;
        }
      });
  }

  closeDetailModal(): void {
    this.detailRequest?.unsubscribe();
    this.detailDialog.nativeElement.close();
    this.selectedAttemptEmail = null;
    this.detailModalLoading = false;
    this.attemptDetail = null;
    this.directoryOpen = false;
    this.questions = [];
    this.sections = [];
  }

  setActiveQuestion(index: number): void {
    if (!this.questions[index]) return;
    this.activeQuestionIndex = index;
    if (this.directoryOpen) this.directoryToggle?.nativeElement.focus({ preventScroll: true });
    this.directoryOpen = false;
    this.questionBody?.nativeElement.scrollTo(0, 0);
    this.detailDialog.nativeElement.querySelector<HTMLElement>('[data-question="' + index + '"]')
      ?.scrollIntoView({ block: 'nearest' });
  }
}
