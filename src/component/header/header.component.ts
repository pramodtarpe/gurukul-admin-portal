import { Component, ElementRef, OnInit, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../service/auth/auth.service';
import { CommunicationService } from '../../service/communication/communication.service';

interface AdminProfile {
  name?: string;
  email?: string;
  phoneNumber?: string;
  profilePictureUrl?: string | null;
}

@Component({
  selector: 'ga-header',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './header.component.html',
  styleUrl: './header.component.scss'
})
export class HeaderComponent implements OnInit {
  @ViewChild('profileTrigger') private profileTrigger!: ElementRef<HTMLButtonElement>;
  @ViewChild('editDialog') private editDialog!: ElementRef<HTMLDialogElement>;

  private readonly authService = inject(AuthService);
  private readonly communicationService = inject(CommunicationService);
  private readonly router = inject(Router);

  profileData: AdminProfile | null = null;
  profileLoadFailed = false;
  avatarUrl: string | null = null;
  initials = 'A';
  isDropdownOpen = false;
  isLoggingOut = false;
  isUpdatingProfile = false;

  readonly profileForm = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    phoneNumber: ['', [Validators.pattern('^[0-9+ -]*$')]]
  });

  get displayName(): string {
    return this.profileData?.name?.trim() || 'Admin';
  }

  ngOnInit(): void {
    this.fetchProfile();
  }

  fetchProfile(): void {
    this.profileLoadFailed = false;
    this.communicationService.getAdminProfile().subscribe({
      next: (data: AdminProfile | null) => {
        if (!data) {
          this.profileLoadFailed = true;
          return;
        }
        this.profileData = data;
        const url = data.profilePictureUrl?.trim();
        this.avatarUrl = url && url !== 'null' ? url : null;
        this.updateInitials();
      },
      error: () => {
        this.profileLoadFailed = true;
      }
    });
  }

  private updateInitials(): void {
    const parts = this.displayName.split(/\s+/);
    const names = parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts;
    // Keep Devanagari vowel marks and conjuncts with the initial.
    const letters = new Intl.Segmenter('mr', { granularity: 'grapheme' });
    this.initials = names.map(name => letters.segment(name).containing(0)?.segment).join('').toUpperCase();
  }

  closeIfOutside(target: EventTarget | null, account: HTMLElement): void {
    if (target instanceof Node && !account.contains(target)) {
      this.isDropdownOpen = false;
    }
  }

  dismissDropdown(): void {
    this.isDropdownOpen = false;
    this.profileTrigger.nativeElement.focus();
  }

  openEditModal(): void {
    this.profileForm.reset({
      name: this.profileData?.name || '',
      phoneNumber: this.profileData?.phoneNumber || ''
    });
    // The native dialog restores focus to the trigger, not the removed edit button.
    this.dismissDropdown();
    this.editDialog.nativeElement.showModal();
  }

  onSaveProfile(): void {
    if (this.profileForm.invalid || this.isUpdatingProfile) return;

    this.isUpdatingProfile = true;
    const updatedData = this.profileForm.getRawValue();

    this.communicationService.updateAdminProfile(updatedData)
      .pipe(finalize(() => this.isUpdatingProfile = false))
      .subscribe({
        next: () => {
          this.profileData = { ...this.profileData, ...updatedData };
          this.updateInitials();
          this.editDialog.nativeElement.close();
        },
        error: (err) => {
          console.error('Failed to update profile', err);
          alert('Failed to update profile. Please try again.');
        }
      });
  }

  onLogout(): void {
    if (this.isLoggingOut) return;
    this.isLoggingOut = true;

    this.authService.logoutApi()
      .pipe(
        finalize(() => {
          this.authService.logout();
          this.router.navigate(['/auth']);
          this.isLoggingOut = false;
          this.isDropdownOpen = false;
        })
      )
      .subscribe({
        error: (err) => {
          console.warn('Server logout failed, clearing local session anyway.', err);
        }
      });
  }
}
