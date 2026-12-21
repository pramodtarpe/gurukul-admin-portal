import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { SubnavMenuComponent } from './subnav-menu.component';

describe('SubnavMenuComponent', () => {
  let fixture: ComponentFixture<SubnavMenuComponent>;
  let panel: HTMLElement;
  let toggle: HTMLButtonElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SubnavMenuComponent],
      providers: [provideRouter([{ path: 'exam', children: [] }])]
    }).compileComponents();

    fixture = TestBed.createComponent(SubnavMenuComponent);
    fixture.detectChanges();
    panel = fixture.nativeElement.querySelector('#admin-sidebar-panel');
    toggle = panel.querySelector('button')!;
  });

  function toggleDrawer(): void {
    toggle.click();
    fixture.detectChanges();
  }

  it('starts as a rail and exposes the expanded state on the toggle', () => {
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(panel.querySelectorAll('a').length).toBe(7);
    toggleDrawer();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.getAttribute('aria-label')).toBe('Collapse navigation');
    toggleDrawer();
    expect(panel.classList).toContain('collapsed');
  });

  it('dismisses on Escape or backdrop click and returns focus to the toggle', () => {
    toggleDrawer();
    const link = panel.querySelector('a')!;
    link.focus();
    link.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(document.activeElement).toBe(toggle);
    expect(fixture.nativeElement.querySelector('.drawer-backdrop')).toBeNull();

    toggleDrawer();
    link.focus();
    fixture.nativeElement.querySelector('.drawer-backdrop').click();
    fixture.detectChanges();
    expect(document.activeElement).toBe(toggle);
    expect(panel.classList).toContain('collapsed');
  });

  it('closes on navigation and highlights the current page even with filters', async () => {
    toggleDrawer();
    const exam = panel.querySelector<HTMLAnchorElement>('a[href="/exam"]')!;
    exam.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(panel.classList).toContain('collapsed');
    const router = TestBed.inject(Router);
    expect(router.url).toBe('/exam');

    await fixture.ngZone!.run(() => router.navigateByUrl('/exam?type=POLICE_BHARTI'));
    fixture.detectChanges();
    expect(panel.querySelectorAll('.active').length).toBe(1);
    expect(exam.getAttribute('aria-current')).toBe('page');
  });

  it('lets keyboard focus leave the drawer without pulling it back to the toggle', () => {
    const outside = document.createElement('button');
    fixture.nativeElement.append(outside);
    toggleDrawer();
    toggle.focus();
    panel.querySelector('a')!.focus();
    expect(fixture.componentInstance.collapsed).toBeFalse();
    outside.focus();
    expect(fixture.componentInstance.collapsed).toBeTrue();
    expect(document.activeElement).toBe(outside);
  });

  it('keeps maintenance accessible while the other links scroll on short screens', async () => {
    panel.style.height = '320px';
    const scroller = panel.querySelector<HTMLElement>('.sidebar-wrapper')!;
    const lastLink = scroller.querySelector<HTMLAnchorElement>('a[href="/ads"]')!;
    const footer = panel.querySelector<HTMLElement>('.maintenance-footer')!;
    const footerTop = footer.getBoundingClientRect().top;
    expect(scroller.scrollHeight).toBeGreaterThan(scroller.clientHeight);
    scroller.scrollTop = scroller.scrollHeight;
    // Let Chrome paint the scrolled frame before measuring the anchored label.
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    expect(footer.getBoundingClientRect().top).toBe(footerTop);
    const link = lastLink.getBoundingClientRect();
    expect(link.bottom).toBeLessThanOrEqual(footerTop);
    const label = lastLink.querySelector('.nav-label')!.getBoundingClientRect();
    expect(label.top + label.height / 2).toBeCloseTo(link.top + link.height / 2, 0);
  });

  it('keeps icons centered on both rail sizes and makes room for labels when expanded', () => {
    panel.style.transition = 'none';
    for (const width of [68, 76]) {
      fixture.nativeElement.style.setProperty('--sidebar-rail-width', width + 'px');
      expect(panel.offsetWidth).toBe(width);
      panel.querySelectorAll<HTMLElement>('.nav-link .ph').forEach(icon => {
        const rect = icon.getBoundingClientRect();
        expect(rect.left + rect.width / 2).toBeCloseTo(width / 2);
      });
      toggleDrawer();
      panel.querySelectorAll<HTMLElement>('.nav-label').forEach(label => {
        expect(label.getBoundingClientRect().right).toBeLessThanOrEqual(panel.getBoundingClientRect().right);
        expect(label.scrollWidth).withContext(label.textContent!).toBeLessThanOrEqual(label.clientWidth);
      });
      toggleDrawer();
    }
  });
});
