import { Component, computed, EventEmitter, input, OnChanges, Output, signal, SimpleChanges } from '@angular/core';
import { CONTENT_CATEGORIES, ContentCategory, resolveContentCategory } from '../../app/models/content-category';
import { ItemSalesComponent } from '../item-sales/item-sales.component';

@Component({
  selector: 'ga-management-list',
  standalone: true,
  imports: [ItemSalesComponent],
  templateUrl: './management-list.component.html',
  styleUrl: './management-list.component.scss'
})
export class ManagementListComponent<T extends { title: string }> implements OnChanges {
  readonly kind = input.required<'exam' | 'file'>();
  salesItem: { id: string; title: string } | null = null;
  readonly items = input.required<readonly T[]>();
  readonly category = input.required<ContentCategory>();
  readonly loading = input.required<boolean>();
  readonly loadFailed = input.required<boolean>();
  readonly page = input.required<number>();
  readonly hasNext = input.required<boolean>();

  @Output() categoryChange = new EventEmitter<ContentCategory>();
  @Output() previous = new EventEmitter<void>();
  @Output() next = new EventEmitter<void>();
  @Output() retry = new EventEmitter<void>();

  readonly categories = CONTENT_CATEGORIES;
  readonly resolveCategory = resolveContentCategory;
  readonly search = signal('');
  readonly visibleItems = computed(() => {
    const term = this.search().trim().toLowerCase();
    return term
      ? this.items().filter(item => item.title?.toLowerCase().includes(term))
      : this.items();
  });

  ngOnChanges(changes: SimpleChanges): void {
    // The API returns a single cursor page, not a searchable catalogue.
    if (changes['category'] || changes['page']) this.search.set('');
  }
}
