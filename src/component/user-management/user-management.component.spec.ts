import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { CommunicationService } from '../../service/communication/communication.service';
import { UserManagementComponent } from './user-management.component';

describe('UserManagementComponent', () => {
  let fixture: ComponentFixture<UserManagementComponent>;
  let root: HTMLElement;
  let service: jasmine.SpyObj<CommunicationService>;
  const user = {
    name: 'Asha Patil', email: 'asha@example.org', phoneNumber: '9876543210',
    accountCreatedDate: 1704137400, profilePictureUrl: 'null'
  };

  function click(selector: string): void {
    root.querySelector<HTMLButtonElement>(selector)!.click();
    fixture.detectChanges();
  }

  function search(value: string): void {
    const input = root.querySelector('input')!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    click('button[type="submit"]');
  }

  beforeEach(async () => {
    service = jasmine.createSpyObj<CommunicationService>('CommunicationService', ['getAllUsers', 'getUserProfileByEmail']);
    service.getAllUsers.and.returnValue(of({
      items: [user, { email: 'test@example.org' }], lastEvaluatedKey: 'second'
    }));
    TestBed.configureTestingModule({
      imports: [UserManagementComponent],
      providers: [{ provide: CommunicationService, useValue: service }]
    });
    fixture = TestBed.createComponent(UserManagementComponent);
    root = fixture.nativeElement;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('uses initials and IST, and only renders a phone number when revealed', () => {
    const rows = root.querySelectorAll('tbody tr');
    expect(rows[0].querySelector('.avatar')?.textContent?.trim()).toBe('AP');
    expect(rows[0].textContent).toContain('02 Jan 2024');
    expect(rows[0].textContent).toContain('01:00 AM IST');
    expect(rows[1].querySelector('.avatar')?.textContent?.trim()).toBe('T');
    expect(rows[1].querySelector('.phone')).toBeNull();
    expect(root.textContent).not.toContain(user.phoneNumber);
    click('tbody .phone button');
    expect(rows[0].textContent).toContain(user.phoneNumber);
    click('tbody .phone button');
    expect(rows[0].textContent).not.toContain(user.phoneNumber);
  });

  it('opens a profile from a row without refetching or revealing the number in the list', () => {
    const trigger = root.querySelector<HTMLButtonElement>('.profile-btn')!;
    trigger.focus();
    click('.profile-btn');
    const dialog = root.querySelector('dialog')!;
    expect(dialog.matches(':modal')).toBeTrue();
    expect(dialog.textContent).toContain(user.email);
    expect(dialog.textContent).not.toContain(user.phoneNumber);
    click('dialog .phone button');
    expect(dialog.textContent).toContain(user.phoneNumber);
    expect(root.querySelector('table')?.textContent).not.toContain(user.phoneNumber);
    click('dialog .close');
    expect(dialog.open).toBeFalse();
    expect(document.activeElement).toBe(trigger);
    expect(service.getUserProfileByEmail).not.toHaveBeenCalled();
    expect(service.getAllUsers).toHaveBeenCalledTimes(1);
  });

  it('validates searches and opens a matching profile without replacing the directory', () => {
    service.getUserProfileByEmail.and.returnValues(
      throwError(() => ({ status: 404 })), of({ userId: '3', name: 'Other user' })
    );
    search('bad address');
    expect(root.querySelector('[role=alert]')?.textContent).toContain('valid email');
    expect(service.getUserProfileByEmail).not.toHaveBeenCalled();
    search('missing@example.org');
    expect(root.querySelector('[role=alert]')?.textContent).toContain('No user found');
    search(' other@example.org ');
    expect(service.getUserProfileByEmail).toHaveBeenCalledWith('other@example.org');
    expect(root.querySelector('[role=alert]')).toBeNull();
    expect(root.querySelector('dialog[open]')?.textContent).toContain('other@example.org');
    click('dialog .close');
    click('[aria-label="Clear search"]');
    expect(fixture.componentInstance.searchEmail).toBe('');
    expect(root.querySelector('table')?.textContent).toContain(user.name);
  });

  it('cancels a pending lookup when the search is cleared', () => {
    const pending = new Subject<unknown>();
    service.getUserProfileByEmail.and.returnValue(pending);
    search(user.email);
    expect(root.querySelector<HTMLButtonElement>('button[type=submit]')!.disabled).toBeTrue();
    click('[aria-label="Clear search"]');
    expect(pending.observed).toBeFalse();
    expect(root.querySelector('dialog')!.open).toBeFalse();
  });

  it('shows loading and empty states on refresh without reusing stale rows', () => {
    const pending = new Subject<unknown>();
    service.getAllUsers.and.returnValue(pending);
    click('.refresh');
    expect(root.querySelector('.state')?.textContent).toContain('Loading users');
    expect(root.querySelector('table')).toBeNull();
    expect(root.querySelector<HTMLButtonElement>('.refresh')!.disabled).toBeTrue();
    pending.next({ items: [] });
    fixture.detectChanges();
    expect(root.textContent).toContain('No registered users yet');
    expect(root.querySelector('nav')).toBeNull();
  });

  it('retries the requested cursor, counts actual rows, and supports empty pages', () => {
    spyOn(console, 'error');
    service.getAllUsers.and.returnValues(
      throwError(() => new Error('Offline')),
      of({ items: [user], lastEvaluatedKey: 'third' }),
      of({ items: [], lastEvaluatedKey: 'fourth' }),
      of({ items: [user] }),
      of({ items: [], lastEvaluatedKey: 'fourth' })
    );
    click('tbody .phone button');
    click('[aria-label="Next page"]');
    expect(document.activeElement).toBe(root.querySelector('#directory-title'));
    expect(root.querySelector('table')).toBeNull();
    click('.state button');
    expect(service.getAllUsers.calls.mostRecent().args).toEqual(['second']);
    expect(root.querySelector('tbody .number')?.textContent?.trim()).toBe('3');
    expect(root.textContent).not.toContain(user.phoneNumber);
    click('[aria-label="Next page"]');
    expect(root.textContent).toContain('No users on this page');
    click('[aria-label="Next page"]');
    expect(root.querySelector('tbody .number')?.textContent?.trim()).toBe('4');
    expect(root.querySelector<HTMLButtonElement>('[aria-label="Next page"]')!.disabled).toBeTrue();
    click('[aria-label="Previous page"]');
    expect(service.getAllUsers.calls.mostRecent().args).toEqual(['third']);
  });

  it('resizes adjacent columns with the keyboard without widening the table', () => {
    root.querySelector<HTMLElement>('.management-page')!.style.width = '1200px';
    const table = root.querySelector('table')!;
    const handle = table.querySelector<HTMLElement>('[role=separator]')!;
    const name = table.querySelector<HTMLElement>('.identity')!;
    const email = table.querySelector<HTMLElement>('.email')!;
    const original = { name: name.offsetWidth, email: email.offsetWidth, table: table.offsetWidth };
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    fixture.detectChanges();
    expect(name.offsetWidth).toBeGreaterThan(original.name);
    expect(email.offsetWidth).toBeLessThan(original.email);
    expect(table.offsetWidth).toBe(original.table);
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    fixture.detectChanges();
    expect(name.offsetWidth).toBe(original.name);
  });

  it('keeps long names, emails, and actions inside narrow and wide workspaces', () => {
    const page = root.querySelector<HTMLElement>('.management-page')!;
    const directory = root.querySelector<HTMLElement>('.directory')!;
    const row = root.querySelector<HTMLElement>('tbody tr')!;
    fixture.componentInstance.users[0].name = 'Patil'.repeat(25);
    fixture.componentInstance.users[0].email = 'mail'.repeat(25) + '@example.org';
    fixture.detectChanges();
    for (const width of [220, 290, 420, 520, 680, 760, 800, 1000, 1200, 1600]) {
      page.style.width = width + 'px';
      for (const element of [page, directory, row, ...Array.from(row.querySelectorAll('td'))]) {
        expect(element.scrollWidth).withContext(width + 'px: ' + element.className)
          .toBeLessThanOrEqual(element.clientWidth + 1);
      }
      const name = row.querySelector('.identity')!.getBoundingClientRect();
      const number = row.querySelector('.number')!.getBoundingClientRect();
      expect(number.right <= name.left || number.left >= name.right)
        .withContext('Serial number overlaps the name at ' + width).toBeTrue();
    }
  });
});
