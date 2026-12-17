import { CommonModule } from '@angular/common';
import { Component, DestroyRef, ElementRef, inject, OnInit, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { CommunicationService } from '../../service/communication/communication.service';

interface Profile {
  userId?: string;
  email?: string;
  name?: string;
  phoneNumber?: string;
  profilePictureUrl?: string | null;
  accountCreatedDate?: number;
}

interface Page {
  cursor?: string;
  offset: number;
}

function userView(profile: Profile) {
  const name = profile.name?.trim();
  const parts = name && name.toLowerCase() !== 'unknown' ? name.split(/\s+/) : [];
  const first = parts[0] || profile.email || '?';
  const last = parts.length > 1 ? parts[parts.length - 1] : '';

  return {
    ...profile,
    name: name || 'Unknown user',
    initials: (first.charAt(0) + last.charAt(0)).toUpperCase(),
    tone: (profile.email || first).toLowerCase().charCodeAt(0) % 5,
    phoneVisible: false
  };
}

@Component({
  selector: 'ga-user-management',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './user-management.component.html',
  styleUrl: './user-management.component.scss'
})
export class UserManagementComponent implements OnInit {
  @ViewChild('profileDialog') private profileDialog!: ElementRef<HTMLDialogElement>;
  @ViewChild('directoryTitle') private directoryTitle!: ElementRef<HTMLElement>;
  private readonly service = inject(CommunicationService);
  private readonly destroyRef = inject(DestroyRef);
  private searchRequest?: Subscription;

  users: ReturnType<typeof userView>[] = [];
  selectedUser?: ReturnType<typeof userView>;
  isLoading = false;
  loadFailed = false;
  page: Page = { offset: 0 };
  readonly history: Page[] = [];
  nextCursor?: string;

  searchEmail = '';
  isSearching = false;
  searchError = '';

  ngOnInit(): void {
    this.loadUsers();
  }

  loadUsers(page: Page = this.page): void {
    if (this.isLoading) return;
    if (page !== this.page) {
      this.page = page;
      this.directoryTitle.nativeElement.focus();
    }
    this.isLoading = true;
    this.loadFailed = false;
    this.users = [];
    this.nextCursor = undefined;
    this.service.getAllUsers(this.page.cursor)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: response => {
          this.users = (response?.items ?? []).map(userView);
          this.nextCursor = response?.lastEvaluatedKey;
          this.isLoading = false;
        },
        error: error => {
          console.error('Error fetching users:', error);
          this.isLoading = false;
          this.loadFailed = true;
        }
      });
  }

  loadNextPage(): void {
    if (!this.nextCursor || this.isLoading) return;
    // Cursor pages may contain different numbers of records.
    this.history.push(this.page);
    this.loadUsers({ cursor: this.nextCursor, offset: this.page.offset + this.users.length });
  }

  loadPreviousPage(): void {
    if (this.isLoading) return;
    const previous = this.history.pop();
    if (previous) this.loadUsers(previous);
  }

  updateSearch(value: string): void {
    this.searchRequest?.unsubscribe();
    this.searchEmail = value;
    this.searchError = '';
    this.isSearching = false;
  }

  onSearchUser(): void {
    if (this.isSearching) return;
    const email = this.searchEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      this.searchError = 'Enter a valid email address.';
      return;
    }

    const notFound = 'No user found with this email address.';
    this.searchError = '';
    this.isSearching = true;
    this.searchRequest = this.service.getUserProfileByEmail(email)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (profile: Profile | null) => {
          this.isSearching = false;
          if (profile?.email || profile?.userId) {
            this.openProfile({ ...profile, email: profile.email || email });
          } else {
            this.searchError = notFound;
          }
        },
        error: error => {
          this.isSearching = false;
          this.searchError = error?.status === 404 ? notFound : 'Couldn’t look up this user. Try again.';
        }
      });
  }

  openProfile(profile: Profile): void {
    if (this.isSearching) this.updateSearch(this.searchEmail);
    // The dialog has its own visibility toggle; revealing a number here never exposes it in the list.
    this.selectedUser = userView(profile);
    this.profileDialog.nativeElement.showModal();
  }

  // Resize adjacent columns as a pair so the table always fits the workspace.
  readonly columns = [
    { label: 'Name', width: 22, min: 14 },
    { label: 'Email address', width: 27, min: 15 },
    { label: 'Phone number', width: 19, min: 17 },
    { label: 'Joined', width: 14, min: 12 }
  ];
  private drag?: { x: number; width: number; tableWidth: number };

  startResize(event: PointerEvent, table: HTMLTableElement, index: number): void {
    if (event.button !== 0) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.drag = { x: event.clientX, width: this.columns[index].width, tableWidth: table.offsetWidth };
  }

  moveResize(event: PointerEvent, index: number): void {
    if (!this.drag || !(event.currentTarget as HTMLElement).hasPointerCapture(event.pointerId)) return;
    this.resize(index, this.drag.width + (event.clientX - this.drag.x) * 100 / this.drag.tableWidth);
  }

  resize(index: number, width: number): void {
    const left = this.columns[index];
    const right = this.columns[index + 1];
    const total = left.width + right.width;
    left.width = Math.min(total - right.min, Math.max(left.min, width));
    right.width = total - left.width;
  }
}
