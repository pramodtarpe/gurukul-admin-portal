import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, map, switchMap } from 'rxjs';
import { CommunicationService } from '../../service/communication/communication.service';
import { NotificationService } from '../../service/notification.service';

interface CarouselSlot {
  index: number;
  imageUrl: string | null;
  previewUrl?: string;
  previewFailed?: boolean;
  removing?: boolean;
}

@Component({
  selector: 'ga-ads-management',
  standalone: true,
  templateUrl: './ads-management.component.html',
  styleUrl: './ads-management.component.scss'
})
export class AdsManagementComponent implements OnInit {
  private readonly service = inject(CommunicationService);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  readonly maxImages = 5;
  readonly imageSlots: CarouselSlot[] = Array.from({ length: this.maxImages }, (_, index) => ({
    index, imageUrl: null
  }));

  isLoadingBanners = false;
  loadFailed = false;
  activeIndex = 0;
  uploadIndex = 0;
  removalIndex = 0;

  get liveCount(): number {
    return this.imageSlots.filter(slot => slot.imageUrl).length;
  }

  get banners(): CarouselSlot[] {
    return this.imageSlots.filter(slot => slot.imageUrl || slot.previewUrl);
  }

  get activeSlot(): CarouselSlot | undefined {
    const slot = this.imageSlots[this.activeIndex];
    return slot.imageUrl || slot.previewUrl ? slot : this.banners[0];
  }

  // Removal compacts the server's list, so don't write to shifting indices.
  get orderChanging(): boolean {
    return this.isLoadingBanners || this.imageSlots.some(slot => slot.removing);
  }

  get busy(): boolean {
    return this.orderChanging || this.imageSlots.some(slot => slot.previewUrl);
  }

  ngOnInit(): void {
    this.loadCarouselBanners();
  }

  loadCarouselBanners(): void {
    if (this.busy) return;
    this.isLoadingBanners = true;
    this.loadFailed = false;
    this.service.getCarouselBanners().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: urls => {
        for (const slot of this.imageSlots) {
          slot.imageUrl = urls[slot.index] || null;
          slot.previewFailed = false;
        }
        this.activeIndex = this.activeSlot?.index ?? 0;
        this.isLoadingBanners = false;
      },
      error: () => {
        this.isLoadingBanners = false;
        this.loadFailed = true;
      }
    });
  }

  movePreview(step: number): void {
    const banners = this.banners;
    if (banners.length < 2) return;
    const current = banners.findIndex(slot => slot.index === this.activeSlot?.index);
    this.activeIndex = banners[(current + step + banners.length) % banners.length].index;
  }

  onFileSelected(event: Event, index: number): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const slot = this.imageSlots[index];
    if (!file || this.loadFailed || this.orderChanging || slot.previewUrl) return;

    if (!file.type.startsWith('image/')) {
      this.notifications.showError('Please select a valid image file.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      this.notifications.showError(`File "${file.name}" exceeds the 5 MB limit.`);
      return;
    }

    const preview = URL.createObjectURL(file);
    slot.previewUrl = preview;
    slot.previewFailed = false;
    this.activeIndex = index;
    const fileName = `carousel/images/ADS_${Date.now()}_${Math.random().toString(36).substring(7)}_${file.name.replace(/[^a-zA-Z0-9.]/g, '_')}`;
    this.service.generateCarouselImagePresignedUrl(fileName, file.type).pipe(
      switchMap(({ uploadUrl, fileUrl }) => {
        if (!uploadUrl || !fileUrl) throw new Error('Missing carousel upload or file URL');
        return this.service.uploadCarouselImageToS3(uploadUrl, file).pipe(
          switchMap(() => this.service.replaceCarouselImage(index, fileUrl)),
          map(() => fileUrl)
        );
      }),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        URL.revokeObjectURL(preview);
        slot.previewUrl = undefined;
        slot.previewFailed = false;
      })
    ).subscribe({
      next: url => {
        slot.imageUrl = url;
        this.notifications.showSuccess(`Banner in slot ${index + 1} is live.`);
      },
      error: () => this.notifications.showError(`Failed to upload "${file.name}". Please try again.`)
    });
  }

  removeImage(index: number): void {
    const slot = this.imageSlots[index];
    if (this.busy || this.loadFailed || !slot.imageUrl) return;
    slot.removing = true;
    this.service.removeCarouselImage(index).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        slot.removing = false;
        this.loadCarouselBanners();
        this.notifications.showSuccess('Banner removed.');
      },
      error: () => {
        slot.removing = false;
        this.notifications.showError('Failed to remove banner. Please try again.');
      }
    });
  }
}
