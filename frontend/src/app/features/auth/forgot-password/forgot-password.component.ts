import { Component, inject, ChangeDetectionStrategy } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { ThemeService } from '../../../core/services/theme.service';

@Component({
  selector: 'app-forgot-password',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './forgot-password.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./forgot-password.component.css']
})
export class ForgotPasswordComponent {
  private authService = inject(AuthService);
  private router = inject(Router);
  themeService = inject(ThemeService);

  step: 'REQUEST' | 'RESET' = 'REQUEST';
  email = '';
  token = '';
  newPassword = '';
  confirmPassword = '';
  isLoading = false;
  successMessage = '';
  errorMessage = '';
  readonly currentYear = new Date().getFullYear();

  requestReset() {
    if (!this.email.trim()) {
      this.errorMessage = 'Please enter your email address';
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';

    this.authService.forgotPassword(this.email.trim()).subscribe({
      next: res => {
        this.isLoading = false;
        this.successMessage = res.message;
        if (res.reset_token) {
          this.token = res.reset_token;
        }
        this.step = 'RESET';
      },
      error: err => {
        this.isLoading = false;
        this.errorMessage = err.error?.detail || 'Failed to request password reset';
      }
    });
  }

  submitNewPassword() {
    if (!this.token.trim() || !this.newPassword) {
      this.errorMessage = 'Please provide the reset token and new password';
      return;
    }

    if (this.newPassword !== this.confirmPassword) {
      this.errorMessage = 'Passwords do not match';
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';

    this.authService.resetPassword({
      token: this.token.trim(),
      new_password: this.newPassword
    }).subscribe({
      next: res => {
        this.isLoading = false;
        this.successMessage = res.message;
        setTimeout(() => this.router.navigate(['/login']), 2500);
      },
      error: err => {
        this.isLoading = false;
        this.errorMessage = err.error?.detail || 'Invalid or expired reset token';
      }
    });
  }
}
