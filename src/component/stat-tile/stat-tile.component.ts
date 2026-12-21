import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

const countFormat = new Intl.NumberFormat('en-IN');

@Component({
  selector: 'ga-stat-tile',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './stat-tile.component.html',
  styleUrl: './stat-tile.component.scss'
})
export class StatTileComponent {
  readonly label = input.required<string>();
  readonly artwork = input.required<'users' | 'exams' | 'pdfs'>();
  readonly link = input.required<string>();
  readonly action = input.required<string>();
  readonly value = input<number>();
  readonly isLoading = input(false);

  readonly formattedValue = computed(() => {
    const count = this.value();
    return count == null ? '—' : countFormat.format(count);
  });
}
