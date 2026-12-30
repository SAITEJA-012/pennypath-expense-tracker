import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/services/auth.service';
import { ThemeService, ThemeMode } from '../../core/services/theme.service';
import { User } from '../../core/models/user.model';
import { CurrencySelectComponent } from '../../shared/components/currency-select/currency-select.component';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, FormsModule, CurrencySelectComponent],
  templateUrl: './profile.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./profile.component.css']
})
export class ProfileComponent implements OnInit {
  authService = inject(AuthService);
  themeService = inject(ThemeService);

  fullName = '';
  email = '';
  currencyCode = 'INR';
  newPassword = '';
  confirmPassword = '';
  showNewPassword = false;
  showConfirmPassword = false;
  showAccountPassword = false;
  sessionPassword = '••••••••';

  isSaving = false;
  successMessage = '';
  errorMessage = '';

  ngOnInit() {
    const u = this.authService.currentUser();
    if (u) {
      this.fullName = u.full_name;
      this.email = u.email || '';
      this.currencyCode = u.currency_code || 'INR';
    }
    try {
      const saved = sessionStorage.getItem('pp_session_pwd');
      if (saved) {
        this.sessionPassword = saved;
      }
    } catch (_) {}
  }

  toggleAccountPassword() {
    this.showAccountPassword = !this.showAccountPassword;
  }

  saveProfile() {
    if (!this.fullName.trim()) {
      this.errorMessage = 'Full name cannot be empty';
      return;
    }

    const trimmedEmail = this.email.trim().toLowerCase();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      this.errorMessage = 'Please enter a valid email address or leave it blank';
      return;
    }

    if (this.newPassword && this.newPassword !== this.confirmPassword) {
      this.errorMessage = 'New passwords do not match';
      return;
    }

    this.isSaving = true;
    this.errorMessage = '';
    this.successMessage = '';

    this.authService.updateProfile({
      full_name: this.fullName.trim(),
      email: trimmedEmail || null,
      currency_code: this.currencyCode,
      password: this.newPassword || undefined
    }).subscribe({
      next: updated => {
        this.isSaving = false;
        this.email = updated.email || '';
        this.successMessage = 'Profile updated successfully!';
        if (this.newPassword) {
          this.sessionPassword = this.newPassword;
          try {
            sessionStorage.setItem('pp_session_pwd', this.newPassword);
          } catch (_) {}
        }
        this.newPassword = '';
        this.confirmPassword = '';
      },
      error: err => {
        this.isSaving = false;
        this.errorMessage = err.error?.detail || 'Failed to update profile';
      }
    });
  }

  setTheme(mode: ThemeMode) {
    this.themeService.setTheme(mode);
  }

  logout() {
    this.authService.logout();
  }
}
