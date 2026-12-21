import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { CommunicationService, DashboardStats } from '../../service/communication/communication.service';
import { AdminHomeComponent } from './admin-home.component';

describe('AdminHomeComponent', () => {
  let fixture: ComponentFixture<AdminHomeComponent>;
  let root: HTMLElement;
  let service: jasmine.SpyObj<CommunicationService>;
  const stats = { totalUsers: 1234567, totalExams: 0, totalPdfs: 58 };
  const article = { newsId: '1', title: 'पोलीस भरती', createdDate: 1724412000, imageUrls: [] };

  beforeEach(() => {
    service = jasmine.createSpyObj<CommunicationService>('CommunicationService', ['getDashboardStats', 'getAllPublicNews']);
    service.getDashboardStats.and.returnValue(of(stats));
    service.getAllPublicNews.and.returnValue(of({ items: [article] }));
    TestBed.configureTestingModule({
      imports: [AdminHomeComponent],
      providers: [provideRouter([]), { provide: CommunicationService, useValue: service }]
    });
    fixture = TestBed.createComponent(AdminHomeComponent);
    root = fixture.nativeElement;
  });

  it('links totals and shortcuts to the right tools without clearing an exam draft', () => {
    fixture.detectChanges();
    const links = Array.from(root.querySelectorAll('a'), link => link.getAttribute('href'));
    expect(links).toEqual(['/users', '/exam', '/file', '/create-exam?loadDraft=true', '/upload-file', '/ads', '/maintenance', '/news']);
    expect(root.querySelector('[href="/users"]')?.textContent).toContain('12,34,567');
    expect(root.querySelector('[href="/exam"]')?.textContent).toContain('0');
    expect(root.querySelector('[href="/file"]')?.textContent).toContain('58');
    expect(root.textContent).toContain('6 hours');
  });

  it('loads news independently and cancels pending totals on navigation', () => {
    const pending = new Subject<DashboardStats>();
    service.getDashboardStats.and.returnValue(pending);
    fixture.detectChanges();
    expect(root.querySelector('.totals')?.getAttribute('aria-busy')).toBe('true');
    expect(service.getAllPublicNews).toHaveBeenCalledOnceWith(4);
    expect(root.querySelector('.news li')?.textContent).toContain(article.title);
    expect(root.querySelector('.news li')?.textContent).toContain('2024');
    fixture.destroy();
    expect(pending.observed).toBeFalse();
  });

  it('distinguishes unavailable totals from zero and retries only the failed request', () => {
    service.getDashboardStats.and.returnValues(throwError(() => new Error('Offline')), of(stats));
    fixture.detectChanges();
    expect(root.querySelector('.totals [role=alert]')).not.toBeNull();
    expect(root.querySelector('.totals strong')?.textContent).toBe('—');
    root.querySelector<HTMLButtonElement>('.totals button')!.click();
    fixture.detectChanges();
    expect(root.querySelector('.totals [role=alert]')).toBeNull();
    expect(root.querySelector('.totals strong')?.textContent).toBe('12,34,567');
    expect(service.getAllPublicNews).toHaveBeenCalledTimes(1);
  });

  it('distinguishes failed news from an empty feed and keeps the totals available', () => {
    service.getAllPublicNews.and.returnValues(throwError(() => new Error('Offline')), of({ items: [] }));
    fixture.detectChanges();
    expect(root.querySelector('.news [role=alert]')).not.toBeNull();
    expect(root.querySelector('.totals strong')?.textContent).toBe('12,34,567');
    root.querySelector<HTMLButtonElement>('.news button')!.click();
    fixture.detectChanges();
    expect(root.querySelector('.news [role=status]')?.textContent).toContain('No published news yet');
    expect(service.getDashboardStats).toHaveBeenCalledTimes(1);
  });

  it('fits long headlines and large totals in phone, tablet and desktop workspaces', async () => {
    service.getAllPublicNews.and.returnValue(of({ items: [{ ...article, title: 'भरती'.repeat(100) }] }));
    fixture.detectChanges();
    const images = Array.from(root.querySelectorAll<HTMLImageElement>('.totals img'));
    await Promise.all(images.map(image => image.decode()));
    const totals = root.querySelectorAll<HTMLElement>('ga-stat-tile');
    for (const width of [220, 300, 480, 620, 745, 850, 1024, 1360, 1600]) {
      root.style.width = width + 'px';
      for (const element of [root, ...Array.from(root.querySelectorAll<HTMLElement>('.panel, .panel li, a'))]) {
        expect(element.scrollWidth).withContext(width + 'px: ' + element.className)
          .toBeLessThanOrEqual(element.clientWidth + 1);
      }
      expect(images.every(image => image.clientWidth > 0)).withContext(width + 'px artwork').toBeTrue();
      const singleRow = totals[0].offsetTop === totals[2].offsetTop;
      if (width <= 480) expect(singleRow).toBeFalse();
      if (width >= 850) expect(singleRow).toBeTrue();
    }
  });
});
