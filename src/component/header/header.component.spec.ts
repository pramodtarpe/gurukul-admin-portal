import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { AuthService } from '../../service/auth/auth.service';
import { CommunicationService } from '../../service/communication/communication.service';
import { HeaderComponent } from './header.component';

describe('HeaderComponent', () => {
  let fixture: ComponentFixture<HeaderComponent>;
  let root: HTMLElement;
  let trigger: HTMLButtonElement;
  let service: jasmine.SpyObj<CommunicationService>;
  let auth: jasmine.SpyObj<AuthService>;
  let router: jasmine.SpyObj<Router>;
  const profile = {
    name: 'Asha Devi Patil', email: 'asha@example.org', phoneNumber: '9876543210', profilePictureUrl: 'null'
  };

  beforeEach(() => {
    service = jasmine.createSpyObj('CommunicationService', ['getAdminProfile', 'updateAdminProfile']);
    service.getAdminProfile.and.returnValue(of(profile));
    auth = jasmine.createSpyObj('AuthService', ['logoutApi', 'logout']);
    router = jasmine.createSpyObj('Router', ['navigate']);
    TestBed.configureTestingModule({
      imports: [HeaderComponent],
      providers: [
        { provide: CommunicationService, useValue: service },
        { provide: AuthService, useValue: auth },
        { provide: Router, useValue: router }
      ]
    });
    fixture = TestBed.createComponent(HeaderComponent);
    root = fixture.nativeElement;
    trigger = root.querySelector('.user-profile-trigger')!;
  });

  function click(button: HTMLElement): void {
    button.click();
    fixture.detectChanges();
  }

  it('shows the same identity in the trigger and account panel without a remote fallback', () => {
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(trigger.querySelector('img')).toBeNull();
    expect(trigger.querySelector('.avatar')?.textContent?.trim()).toBe('AP');
    click(trigger);
    const panel = root.querySelector('#profile-menu')!;
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(panel.querySelector('.avatar')?.textContent?.trim()).toBe('AP');
    expect(panel.textContent).toContain(profile.email);
    expect(panel.textContent).toContain(profile.phoneNumber);
    click(trigger);
    expect(root.querySelector('#profile-menu')).toBeNull();
  });

  it('falls back to Marathi initials if a profile photo fails', () => {
    service.getAdminProfile.and.returnValue(of({ name: 'सीमा पाटील', profilePictureUrl: 'assets/gurukul-logo-round.png' }));
    fixture.detectChanges();
    trigger.querySelector('img')!.dispatchEvent(new Event('error'));
    click(trigger);
    expect(root.querySelectorAll('.avatar img').length).toBe(0);
    expect(trigger.querySelector('.avatar')?.textContent?.trim()).toBe('सीपा');
  });

  it('restores focus on Escape and dismisses on outside clicks or focus changes', () => {
    fixture.detectChanges();
    click(trigger);
    const edit = root.querySelector<HTMLButtonElement>('.menu-item-btn')!;
    edit.focus();
    edit.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(document.activeElement).toBe(trigger);
    expect(root.querySelector('#profile-menu')).toBeNull();

    click(trigger);
    click(root.querySelector('h1')!);
    expect(root.querySelector('#profile-menu')).toBeNull();

    const outside = document.createElement('button');
    root.append(outside);
    click(trigger);
    root.querySelector<HTMLButtonElement>('.logout-btn')!.focus();
    outside.focus();
    fixture.detectChanges();
    expect(root.querySelector('#profile-menu')).toBeNull();
    expect(document.activeElement).toBe(outside);
  });

  it('prefills the profile dialog and refreshes the visible name and initials after saving', () => {
    service.updateAdminProfile.and.returnValue(of({}));
    fixture.detectChanges();
    click(trigger);
    click(root.querySelector('.menu-item-btn')!);
    const dialog = root.querySelector('dialog')!;
    expect(dialog.open).toBeTrue();
    expect(root.querySelector('#profile-menu')).toBeNull();
    const input = dialog.querySelector('input')!;
    expect(input.value).toBe(profile.name);
    expect(document.activeElement).toBe(input);
    input.value = 'Jaya Shah';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const save = dialog.querySelector<HTMLButtonElement>('.save-btn')!;
    expect(save.disabled).toBeFalse();
    click(save);
    expect(service.updateAdminProfile).toHaveBeenCalledOnceWith({ name: 'Jaya Shah', phoneNumber: profile.phoneNumber });
    expect(dialog.open).toBeFalse();
    expect(document.activeElement).toBe(trigger);
    expect(trigger.textContent).toContain('Jaya Shah');
    expect(trigger.querySelector('.avatar')?.textContent?.trim()).toBe('JS');
  });

  it('offers a retry when loading fails and keeps sign out available', () => {
    service.getAdminProfile.and.returnValues(throwError(() => new Error('offline')), of(profile));
    fixture.detectChanges();
    click(trigger);
    expect(root.textContent).toContain('Could not load profile');
    expect(root.querySelector('.logout-btn')).not.toBeNull();
    click(root.querySelector('.menu-item-btn')!);
    expect(root.querySelector('#profile-menu')?.textContent).toContain(profile.email);
  });

  it('prevents duplicate sign outs and redirects after logout', () => {
    const pending = new Subject<void>();
    auth.logoutApi.and.returnValue(pending);
    fixture.detectChanges();
    click(trigger);
    const logout = root.querySelector<HTMLButtonElement>('.logout-btn')!;
    click(logout);
    expect(logout.disabled).toBeTrue();
    click(logout);
    expect(auth.logoutApi).toHaveBeenCalledTimes(1);
    pending.complete();
    expect(auth.logout).toHaveBeenCalledTimes(1);
    expect(router.navigate).toHaveBeenCalledOnceWith(['/auth']);
  });

  it('fits the academy, profile and open panel at phone, tablet and desktop widths', () => {
    service.getAdminProfile.and.returnValue(of({
      ...profile, name: 'Patil'.repeat(15), email: 'asha'.repeat(16) + '@example.org'
    }));
    fixture.detectChanges();
    click(trigger);
    const panel = root.querySelector<HTMLElement>('#profile-menu')!;
    panel.style.animation = 'none';
    const heading = root.querySelector('h1')!;
    expect(heading.textContent).toBe('गुरुकुल करिअर अकॅडमी, गडचिरोली');
    for (const width of [320, 375, 440, 441, 600, 601, 720, 721, 1280]) {
      const rail = width <= 720 ? 68 : 76;
      root.style.width = width + 'px';
      root.style.setProperty('--sidebar-rail-width', rail + 'px');
      root.style.setProperty('--header-height', width <= 720 ? '60px' : '68px');
      const bar = root.querySelector('header')!.getBoundingClientRect();
      const logo = root.querySelector('.app-logo')!.getBoundingClientRect();
      const title = root.querySelector('.brand-copy')!.getBoundingClientRect();
      const profileButton = trigger.getBoundingClientRect();
      const menu = panel.getBoundingClientRect();
      expect(logo.left + logo.width / 2 - bar.left).withContext(width + 'px').toBeCloseTo(rail / 2);
      expect(title.top >= bar.top && title.bottom <= bar.bottom).withContext(width + 'px').toBeTrue();
      expect(heading.scrollWidth).withContext(width + 'px').toBeLessThanOrEqual(heading.clientWidth);
      expect(title.right).toBeLessThan(profileButton.left);
      expect(profileButton.right).toBeLessThanOrEqual(bar.right);
      expect(profileButton.height).toBeGreaterThanOrEqual(44);
      expect(menu.left >= bar.left && menu.right <= bar.right).withContext(width + 'px').toBeTrue();
      expect(panel.scrollWidth).toBeLessThanOrEqual(panel.clientWidth);
    }
  });
});
