import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { CommunicationService } from '../../service/communication/communication.service';
import { UserAttemptsComponent } from './user-attempts.component';

describe('UserAttemptsComponent', () => {
  let fixture: ComponentFixture<UserAttemptsComponent>;
  let service: jasmine.SpyObj<CommunicationService>;
  let list: HTMLDialogElement;
  let review: HTMLDialogElement;
  const attempt = {
    email: 'student@example.org', score: 1, correctCount: 1, totalQuestions: 4, lastAttemptDate: 1724412000
  };
  const detail = {
    ...attempt, examTitle: 'Practice exam', examType: 'POLICE_BHARTI', wrongCount: 1, unattemptedCount: 1,
    sections: [
      { sectionTitle: 'Math', questions: [
        { text: 'What is $$2+2$$?', options: ['4', '5'], correctAnswersIndex: 0, selectedAnswerIndex: 1 },
        { text: 'Select even numbers', options: ['4', '6'], correctAnswersIndex: [0, 1], selectedAnswerIndex: [1, 0] }
      ] },
      { sectionTitle: 'Empty', questions: [] },
      { sectionTitle: 'Science', questions: [
        { text: 'Not answered', options: ['A', 'B'], correctAnswersIndex: 1, selectedAnswerIndex: [] },
        { text: 'No key', options: ['A', 'B'], correctAnswersIndex: null, selectedAnswerIndex: 0 }
      ] }
    ]
  };

  function click(parent: HTMLElement, selector: string): void {
    parent.querySelector<HTMLButtonElement>(selector)!.click();
    fixture.detectChanges();
  }

  beforeEach(() => {
    service = jasmine.createSpyObj<CommunicationService>('CommunicationService', [
      'getExamAttempts', 'getExamAttemptByEmail', 'getUserProfileByEmail'
    ]);
    service.getExamAttempts.and.returnValue(of({
      items: [attempt, { ...attempt, email: 'test@example.org' }], lastEvaluatedKey: 'page-two'
    }));
    service.getExamAttemptByEmail.and.returnValue(of(detail));
    service.getUserProfileByEmail.and.returnValue(of({ name: 'Student', phoneNumber: '12345' }));
    TestBed.configureTestingModule({
      imports: [UserAttemptsComponent],
      providers: [{ provide: CommunicationService, useValue: service }]
    });
    fixture = TestBed.createComponent(UserAttemptsComponent);
    fixture.componentRef.setInput('examId', 'exam-1');
    fixture.componentRef.setInput('examTitle', 'Practice exam');
    fixture.detectChanges();
    list = fixture.nativeElement.querySelector('.modal-overlay');
    review = fixture.nativeElement.querySelector('.detail-modal-overlay');
  });

  it('opens the review for the selected user and returns focus to the filtered list on Escape', () => {
    expect(list.matches(':modal')).toBeTrue();
    const search = list.querySelector('input')!;
    search.value = 'STUDENT';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(list.querySelectorAll('tbody tr').length).toBe(1);
    const trigger = list.querySelector<HTMLButtonElement>('.review-btn')!;
    trigger.focus();
    click(list, '.review-btn');
    expect(service.getExamAttemptByEmail).toHaveBeenCalledOnceWith('exam-1', attempt.email);
    expect(review.matches(':modal')).toBeTrue();
    expect(review.querySelector('#review-user')?.textContent).toContain(attempt.email);
    expect(review.querySelector('.metrics')?.textContent).toContain('1 / 4');
    review.dispatchEvent(new Event('cancel', { cancelable: true }));
    fixture.detectChanges();
    expect(review.open).toBeFalse();
    expect(list.open).toBeTrue();
    expect(document.activeElement).toBe(trigger);
    expect(search.value).toBe('STUDENT');
    const close = spyOn(fixture.componentInstance.close, 'emit');
    list.dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(close).toHaveBeenCalledTimes(1);
    expect(list.open).toBeFalse();
  });

  it('distinguishes selected and correct answers, including multi-select, unanswered and unmapped questions', () => {
    click(list, '.review-btn');
    expect(review.querySelector('.prompt .katex')).not.toBeNull();
    expect(review.querySelector('.options .correct')?.textContent).toContain('Correct answer');
    expect(review.querySelector('.options .incorrect')?.textContent).toContain('Selected answer');
    expect(review.querySelector('.options .incorrect .ph-check-circle')).toBeNull();
    expect(review.querySelector<HTMLButtonElement>('[aria-label="Previous question"]')!.disabled).toBeTrue();
    click(review, '[aria-label="Next question"]');
    expect(review.querySelector('.verdict')?.textContent).toContain('Correct');
    expect(review.querySelectorAll('.options .correct .option-label').length).toBe(2);
    click(review, '[aria-label="Next question"]');
    expect(review.querySelector('.question-header')?.textContent).toContain('Science');
    expect(review.querySelector('.verdict')?.textContent).toContain('Unanswered');
    expect(review.querySelector('.question-grid [aria-current]')?.textContent?.trim()).toBe('1');
    click(review, '[data-question="3"]');
    expect(review.querySelector('.verdict')?.textContent).toContain('Unmapped');
    expect(review.querySelector('.options .incorrect')).toBeNull();
    expect(review.querySelector<HTMLButtonElement>('[aria-label="Next question"]')!.disabled).toBeTrue();
    click(review, '.back-btn');
    expect(review.open).toBeFalse();
  });

  it('cancels in-flight reviews when closed, handles errors inline, and retries without losing the list', () => {
    const pending = new Subject<unknown>();
    service.getExamAttemptByEmail.and.returnValues(pending, throwError(() => new Error('Offline')), of(detail));
    spyOn(console, 'error');
    click(list, '.review-btn');
    expect(review.textContent).toContain('Loading attempt details');
    click(review, '.close-btn');
    expect(pending.observed).toBeFalse();
    click(list, '.review-btn');
    expect(review.querySelector('[role=alert]')).not.toBeNull();
    click(review, '[role=alert] button');
    expect(review.querySelector('.question')).not.toBeNull();
    expect(service.getExamAttempts).toHaveBeenCalledTimes(1);
  });

  it('transitions in the requested direction after loading without moving the page controls', () => {
    const body = list.querySelector<HTMLElement>('.list-body')!;
    const footer = list.querySelector('footer')!;
    const footerTop = footer.getBoundingClientRect().top;
    expect(body.dataset['pageDirection']).toBeUndefined();

    for (const direction of ['next', 'previous']) {
      const response = new Subject<unknown>();
      service.getExamAttempts.and.returnValue(response);
      click(list, direction === 'next' ? '[aria-label="Next page"]' : '[aria-label="Previous page"]');
      expect(body.dataset['pageDirection']).toBeUndefined();
      expect(footer.getBoundingClientRect().top).toBeCloseTo(footerTop, 0);
      expect(footer.querySelector('button:enabled')).toBeNull();

      response.next({ items: [attempt] });
      fixture.detectChanges();
      expect(body.dataset['pageDirection']).toBe(direction);
      expect(footer.getBoundingClientRect().top).toBeCloseTo(footerTop, 0);
    }
  });

  it('retries the requested cursor and supports pages with no results', () => {
    spyOn(console, 'error');
    service.getExamAttempts.and.returnValues(throwError(() => new Error('Offline')), of({ items: [] }), of({ items: [attempt] }));
    click(list, '[aria-label="Next page"]');
    expect(list.querySelector('[role=alert]')).not.toBeNull();
    click(list, '[role=alert] button');
    expect(service.getExamAttempts.calls.mostRecent().args).toEqual(['exam-1', 'page-two']);
    expect(list.textContent).toContain('No attempts on this page');
    click(list, '[aria-label="Previous page"]');
    expect(service.getExamAttempts.calls.mostRecent().args).toEqual(['exam-1', undefined]);
    expect(list.textContent).toContain(attempt.email);
  });

  it('previews profiles on keyboard focus and caches them across visits', fakeAsync(() => {
    const user = list.querySelector<HTMLButtonElement>('.profile-trigger')!;
    user.focus();
    tick(350);
    fixture.detectChanges();
    expect(list.querySelector('[role=tooltip]')?.textContent).toContain('Student');
    user.blur();
    fixture.detectChanges();
    expect(list.querySelector('[role=tooltip]')).toBeNull();
    user.focus();
    tick(350);
    fixture.detectChanges();
    expect(service.getUserProfileByEmail).toHaveBeenCalledOnceWith(attempt.email);
  }));

  it('keeps the list and review usable on narrow screens with long content', () => {
    const longTitle = 'पोलीस भरती ' + 'practice'.repeat(20);
    const longEmail = 'student'.repeat(12) + '@example.org';
    fixture.componentInstance.attempts[0] = { ...attempt, email: longEmail };
    fixture.componentRef.setInput('examTitle', longTitle);
    service.getExamAttemptByEmail.and.returnValue(of({
      ...detail, examTitle: longTitle, sections: [{ sectionTitle: longTitle, questions: [
        { text: longTitle, options: [longTitle, 'B'], selectedAnswerIndex: 0, correctAnswersIndex: 1 }
      ] }]
    }));
    fixture.detectChanges();
    for (const width of [320, 390, 640, 960]) {
      list.style.width = width + 'px';
      expect(list.scrollWidth).withContext('List ' + width).toBeLessThanOrEqual(list.clientWidth + 1);
      click(list, '.review-btn');
      review.style.width = width + 'px';
      expect(review.scrollWidth).withContext('Review ' + width).toBeLessThanOrEqual(review.clientWidth + 1);
      expect(review.querySelector('.question')!.getBoundingClientRect().height).toBeGreaterThan(0);
      if (width === 320) {
        click(review, '.directory-toggle');
        expect(review.querySelector('.directory')!.getBoundingClientRect().height).toBeGreaterThan(0);
        click(review, '[data-question="0"]');
        expect(review.querySelector('.directory-toggle')?.getAttribute('aria-expanded')).toBe('false');
      }
      click(review, '.back-btn');
    }
  });

  it('scrolls long lists and answers independently of the dialog controls', () => {
    const rows = Array.from({ length: 15 }, (_, i) => ({ ...attempt, email: 'student' + i + '@example.org' }));
    service.getExamAttempts.and.returnValue(of({ items: rows }));
    click(list, '[aria-label="Next page"]');
    const body = list.querySelector<HTMLElement>('.list-body')!;
    body.scrollTop = body.scrollHeight;
    const position = body.scrollTop;
    expect(position).toBeGreaterThan(0);
    const questions = Array.from({ length: 100 }, (_, i) => ({
      text: 'Question ' + i + ' ' + 'Long question text. '.repeat(150),
      options: ['A', 'B'], correctAnswersIndex: 1, selectedAnswerIndex: 0
    }));
    service.getExamAttemptByEmail.and.returnValue(of({ ...detail, sections: [{ questions }] }));
    click(list, 'tr:last-child .review-btn');
    const panel = review.querySelector<HTMLElement>('.question')!;
    const footer = review.querySelector('footer')!;
    panel.scrollTop = panel.scrollHeight;
    expect(panel.scrollTop).toBeGreaterThan(0);
    expect(footer.getBoundingClientRect().bottom).toBeLessThanOrEqual(review.getBoundingClientRect().bottom + 1);
    click(review, '[aria-label="Next question"]');
    expect(panel.scrollTop).toBe(0);
    click(review, '.back-btn');
    expect(body.scrollTop).toBe(position);
  });
});
