import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { interval, map, share } from 'rxjs';

// All visible rows share one timer. It stops when the last row is destroyed.
const minuteTick = interval(60_000).pipe(map(() => Date.now()), share());
const relativeTime = new Intl.RelativeTimeFormat('en');
const units = [
  ['year', 365 * 86400],
  ['month', 30 * 86400],
  ['day', 86400],
  ['hour', 3600],
  ['minute', 60],
] as const;

@Component({
  selector: 'ga-created-time',
  standalone: true,
  imports: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (date(); as created) {
      <time [attr.datetime]="created.toISOString()" [title]="created | date:'medium'">
        {{ created | date:'mediumDate' }}
        <span class="time-ago"><i class="ph ph-clock" aria-hidden="true"></i>{{ age() }}</span>
      </time>
    } @else {
      <span class="unknown">Date unavailable</span>
    }
  `,
  styles: `
    time, .time-ago {
      display: flex;
      align-items: center;
      gap: 0.3rem;
      white-space: nowrap;
    }
    time {
      flex-direction: column;
      align-items: flex-start;
      gap: 0.125rem;
      font-size: 0.875rem;
      font-weight: 500;
      color: #334155;
    }
    .time-ago, .unknown {
      font-size: 0.8125rem;
      font-weight: 400;
      color: #58677e;
    }
    .ph { font-size: 0.95rem; }
    @container (max-width: 48rem) {
      time { flex-direction: row; flex-wrap: wrap; gap: 0.15rem 0.75rem; }
    }
  `
})
export class CreatedTimeComponent {
  readonly seconds = input.required<number | null | undefined>();
  private readonly now = toSignal(minuteTick, { initialValue: Date.now() });

  readonly date = computed(() => {
    const seconds = this.seconds();
    if (!seconds || seconds < 0) return null;
    const date = new Date(seconds * 1000);
    return Number.isFinite(date.valueOf()) ? date : null;
  });

  readonly age = computed(() => {
    const created = this.date();
    if (!created) return '';
    const elapsed = (this.now() - created.valueOf()) / 1000;
    for (const [unit, duration] of units) {
      if (Math.abs(elapsed) >= duration) {
        return relativeTime.format(-Math.trunc(elapsed / duration), unit);
      }
    }
    return 'Just now';
  });
}
