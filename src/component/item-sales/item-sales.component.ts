import {
  AfterViewInit, Component, computed, DestroyRef, ElementRef, EventEmitter, inject,
  input, OnDestroy, OnInit, Output, signal, ViewChild
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { formatRevenue } from '../../app/models/price-tier';
import { CommunicationService, ItemSales } from '../../service/communication/communication.service';

@Component({
  selector: 'ga-item-sales',
  standalone: true,
  templateUrl: './item-sales.component.html',
  styleUrl: './item-sales.component.scss'
})
export class ItemSalesComponent implements OnInit, AfterViewInit, OnDestroy {
  readonly type = input.required<'EXAM' | 'PDF'>();
  readonly itemId = input.required<string>();
  readonly titleText = input.required<string>();
  @Output() closed = new EventEmitter<void>();
  @ViewChild('dialog') private dialog!: ElementRef<HTMLDialogElement>;

  private readonly service = inject(CommunicationService);
  private readonly destroyRef = inject(DestroyRef);
  readonly formatRevenue = formatRevenue;
  readonly sales = signal<ItemSales | undefined>(undefined);
  readonly search = signal('');
  readonly buyers = computed(() => {
    const emails = this.sales()?.buyerEmails ?? [];
    const term = this.search().trim().toLowerCase();
    return term ? emails.filter(email => email.toLowerCase().includes(term)) : emails;
  });
  failed = false;

  ngOnInit(): void {
    this.load();
  }

  ngAfterViewInit(): void {
    this.dialog.nativeElement.showModal();
  }

  ngOnDestroy(): void {
    this.dialog?.nativeElement.close();
  }

  load(): void {
    this.failed = false;
    this.service.getItemSales(this.type(), this.itemId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: sales => this.sales.set(sales),
      error: () => this.failed = true
    });
  }
}
