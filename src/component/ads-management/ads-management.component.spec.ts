import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { CommunicationService } from '../../service/communication/communication.service';
import { NotificationService } from '../../service/notification.service';
import { AdsManagementComponent } from './ads-management.component';

describe('AdsManagementComponent', () => {
  let fixture: ComponentFixture<AdsManagementComponent>;
  let root: HTMLElement;
  let service: jasmine.SpyObj<CommunicationService>;
  let notifications: jasmine.SpyObj<NotificationService>;
  const first = 'assets/dashboard/users.svg';
  const second = 'assets/dashboard/exams.svg';

  beforeEach(() => {
    service = jasmine.createSpyObj<CommunicationService>('CommunicationService', [
      'getCarouselBanners', 'generateCarouselImagePresignedUrl', 'uploadCarouselImageToS3',
      'replaceCarouselImage', 'removeCarouselImage'
    ]);
    notifications = jasmine.createSpyObj<NotificationService>('NotificationService', ['showError', 'showSuccess']);
    service.getCarouselBanners.and.returnValue(of([first, second]));
    service.generateCarouselImagePresignedUrl.and.returnValue(of({ uploadUrl: 'upload', fileUrl: second }));
    service.uploadCarouselImageToS3.and.returnValue(of(''));
    service.replaceCarouselImage.and.returnValue(of({}));
    TestBed.configureTestingModule({
      imports: [AdsManagementComponent],
      providers: [
        { provide: CommunicationService, useValue: service },
        { provide: NotificationService, useValue: notifications }
      ]
    });
    fixture = TestBed.createComponent(AdsManagementComponent);
    root = fixture.nativeElement;
  });

  function click(selector: string): void {
    root.querySelector<HTMLButtonElement>(selector)!.click();
    fixture.detectChanges();
  }

  function selectFile(file: File): void {
    const input = root.querySelector('input')!;
    const files = new DataTransfer();
    files.items.add(file);
    input.files = files.files;
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(input.value).toBe('');
  }

  it('shows five empty slots and an upload action only after the initial request succeeds', () => {
    const pending = new Subject<string[]>();
    service.getCarouselBanners.and.returnValue(pending);
    fixture.detectChanges();
    expect(root.querySelector('[role=status]')?.textContent).toContain('Loading');
    expect(root.querySelector('input')).toBeNull();
    pending.next([]);
    fixture.detectChanges();
    expect(root.querySelectorAll('li .upload').length).toBe(5);
    expect(root.querySelector('.capacity')?.textContent).toContain('0 of 5 used');
    expect(root.querySelector('.empty')).not.toBeNull();
    const page = root.querySelector<HTMLElement>('.ads-management-container')!;
    page.style.width = '220px';
    expect(page.scrollWidth).toBeLessThanOrEqual(page.clientWidth + 1);
    const open = spyOn(root.querySelector('input')!, 'click');
    click('.empty button');
    expect(open).toHaveBeenCalled();
    expect(fixture.componentInstance.uploadIndex).toBe(0);
  });

  it('retries failed loads without offering uploads into unknown slots', () => {
    service.getCarouselBanners.and.returnValues(throwError(() => new Error('Offline')), of([first]));
    fixture.detectChanges();
    expect(root.querySelector('[role=alert]')).not.toBeNull();
    expect(root.querySelector('.slots')).toBeNull();
    click('[role=alert] button');
    expect(root.querySelectorAll('.live').length).toBe(1);
    expect(root.querySelector('.arrows')).toBeNull();
  });

  it('previews occupied slots by thumbnail, arrow key and wrapping controls, and expands the current banner', () => {
    service.getCarouselBanners.and.returnValue(of([first, '', second]));
    fixture.detectChanges();
    click('[aria-label="Next banner"]');
    expect(root.querySelector('.stage img:not([hidden])')?.getAttribute('src')).toBe(second);
    expect(root.querySelector('.selected')?.textContent).toContain('Slot 3');
    click('[aria-label="Next banner"]');
    expect(root.querySelector('.selected')?.textContent).toContain('Slot 1');
    click('[aria-label="Previous banner"]');
    expect(root.querySelector('.selected')?.textContent).toContain('Slot 3');
    root.querySelector('.preview')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    fixture.detectChanges();
    expect(root.querySelector('.selected')?.textContent).toContain('Slot 1');
    click('[aria-label="Preview slot 3"]');
    click('.expand');
    expect(root.querySelector('.viewer:modal img')?.getAttribute('src')).toBe(second);
    click('.viewer button');
    expect(root.querySelector('.viewer:modal')).toBeNull();
  });

  it('shows a temporary preview from selection through publishing and writes only to the chosen slot', () => {
    const signing = new Subject<{ uploadUrl: string; fileUrl: string }>();
    service.generateCarouselImagePresignedUrl.and.returnValue(signing);
    const revoke = spyOn(URL, 'revokeObjectURL').and.callThrough();
    fixture.detectChanges();
    spyOn(root.querySelector('input')!, 'click');
    click('[aria-label="Upload banner to slot 4"]');
    const file = new File(['banner'], 'new banner.png', { type: 'image/png' });
    selectFile(file);
    const preview = root.querySelector<HTMLImageElement>('.stage img:not([hidden])')!.src;
    expect(preview).toMatch(/^blob:/);
    expect(root.querySelector('.selected')?.textContent).toContain('Uploading');
    expect(root.querySelector('.remove:enabled')).toBeNull();
    expect(root.querySelector('.capacity')?.textContent).toContain('2 of 5');
    signing.next({ uploadUrl: 'upload', fileUrl: second });
    signing.complete();
    fixture.detectChanges();
    expect(service.uploadCarouselImageToS3).toHaveBeenCalledOnceWith('upload', file);
    expect(service.replaceCarouselImage).toHaveBeenCalledOnceWith(3, second);
    expect(root.querySelector('.capacity')?.textContent).toContain('3 of 5');
    expect(root.querySelector('.stage img:not([hidden])')?.getAttribute('src')).toBe(second);
    expect(revoke).toHaveBeenCalledWith(preview);
  });

  it('keeps the live banner if a replacement fails and allows another selection', () => {
    service.uploadCarouselImageToS3.and.returnValue(throwError(() => new Error('Offline')));
    fixture.detectChanges();
    spyOn(root.querySelector('input')!, 'click');
    click('[aria-label="Replace banner in slot 1"]');
    selectFile(new File(['data'], 'banner.jpg', { type: 'image/jpeg' }));
    expect(service.replaceCarouselImage).not.toHaveBeenCalled();
    expect(root.querySelector('.stage img')?.getAttribute('src')).toBe(first);
    expect(root.querySelector('.selected .action:enabled')).not.toBeNull();
    expect(notifications.showError).toHaveBeenCalled();
  });

  it('keeps a broken banner manageable and retries its preview on refresh', () => {
    fixture.detectChanges();
    root.querySelector('.stage img')!.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(root.querySelector('.stage')?.textContent).toContain('Preview unavailable');
    expect(root.querySelector('.selected .action:enabled')).not.toBeNull();
    click('.page-header .action');
    expect(root.querySelector('.stage img:not([hidden])')?.getAttribute('src')).toBe(first);
  });

  it('cancels an unfinished upload and releases the local preview on navigation', () => {
    const pending = new Subject<string>();
    service.uploadCarouselImageToS3.and.returnValue(pending);
    const revoke = spyOn(URL, 'revokeObjectURL').and.callThrough();
    fixture.detectChanges();
    selectFile(new File(['data'], 'banner.jpg', { type: 'image/jpeg' }));
    const preview = root.querySelector<HTMLImageElement>('.stage img:not([hidden])')!.src;
    fixture.destroy();
    expect(pending.observed).toBeFalse();
    expect(revoke).toHaveBeenCalledWith(preview);
    expect(service.replaceCarouselImage).not.toHaveBeenCalled();
  });

  it('rejects oversized files and non-images before requesting an upload', () => {
    fixture.detectChanges();
    selectFile(new File(['text'], 'note.txt', { type: 'text/plain' }));
    selectFile(new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'big.png', { type: 'image/png' }));
    expect(notifications.showError).toHaveBeenCalledTimes(2);
    expect(service.generateCarouselImagePresignedUrl).not.toHaveBeenCalled();
  });

  it('confirms removal, guards shifting indices and reloads the compacted list', () => {
    const pending = new Subject<void>();
    service.removeCarouselImage.and.returnValue(pending);
    service.getCarouselBanners.and.returnValues(of([first, second]), of([second]));
    fixture.detectChanges();
    click('.remove');
    click('.confirmation button');
    expect(service.removeCarouselImage).not.toHaveBeenCalled();
    click('.remove');
    click('.danger');
    expect(service.removeCarouselImage).toHaveBeenCalledOnceWith(0);
    expect(root.querySelector('.slot-actions button:enabled')).toBeNull();
    expect(root.querySelector('.selected')?.textContent).toContain('Removing');
    pending.next();
    fixture.detectChanges();
    expect(root.querySelector('.stage img')?.getAttribute('src')).toBe(second);
    expect(root.querySelectorAll('.placeholder').length).toBe(4);
  });

  it('keeps all five slots and their actions within narrow and wide layouts', async () => {
    service.getCarouselBanners.and.returnValue(of([first, second, first, second, first]));
    fixture.detectChanges();
    await Promise.all(Array.from(root.querySelectorAll('img'), image => image.decode()));
    const page = root.querySelector<HTMLElement>('.ads-management-container')!;
    const preview = root.querySelector<HTMLElement>('.preview')!;
    const slots = root.querySelector<HTMLElement>('.slots')!;
    expect(root.querySelectorAll('.live').length).toBe(5);
    for (const width of [220, 280, 320, 390, 480, 600, 768, 860, 980, 1200, 1600]) {
      page.style.width = width + 'px';
      for (const element of [page, preview, slots, ...Array.from(root.querySelectorAll<HTMLElement>('li, .preview-controls'))]) {
        expect(element.scrollWidth).withContext(width + 'px: ' + element.className)
          .toBeLessThanOrEqual(element.clientWidth + 1);
      }
      expect(root.querySelector('.stage')!.getBoundingClientRect().height).toBeGreaterThan(0);
      if (width <= 600) expect(slots.offsetTop).toBeGreaterThan(preview.offsetTop);
      if (width >= 980) expect(slots.offsetTop).toBe(preview.offsetTop);
    }
  });
});
