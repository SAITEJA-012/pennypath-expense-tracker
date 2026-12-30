import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { ThemeService } from '../../../core/services/theme.service';
import { CurrencySelectComponent } from '../../../shared/components/currency-select/currency-select.component';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [FormsModule, RouterLink, CurrencySelectComponent],
  templateUrl: './register.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./register.component.css']
})
export class RegisterComponent implements OnInit {
  private authService = inject(AuthService);
  private router = inject(Router);
  themeService = inject(ThemeService);

  ngOnInit() {
    this.authService.warmUp();
  }

  fullName = '';
  username = '';
  email = '';
  password = '';
  confirmPassword = '';
  currencyCode = 'INR';
  agreeTerms = false;
  isLoading = false;
  errorMessage = '';
  showTermsModal = false;
  readonly currentYear = new Date().getFullYear();

  openTermsModal(event?: Event) {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    this.showTermsModal = true;
  }

  closeTermsModal() {
    this.showTermsModal = false;
  }

  acceptTerms() {
    this.agreeTerms = true;
    this.showTermsModal = false;
  }

  register() {
    if (!this.fullName.trim() || !this.username.trim() || !this.password) {
      this.errorMessage = 'Please fill in all required fields';
      return;
    }

    const trimmedEmail = this.email.trim().toLowerCase();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      this.errorMessage = 'Please enter a valid email address or leave it blank';
      return;
    }

    if (this.password !== this.confirmPassword) {
      this.errorMessage = 'Passwords do not match';
      return;
    }

    if (this.password.length < 6) {
      this.errorMessage = 'Password must be at least 6 characters long';
      return;
    }

    if (!this.agreeTerms) {
      this.errorMessage = 'You must agree to the Terms and Conditions';
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';

    this.authService.register({
      full_name: this.fullName.trim(),
      username: this.username.trim().toLowerCase(),
      email: trimmedEmail || null,
      password: this.password,
      currency_code: this.currencyCode
    }).subscribe({
      next: () => {
        try {
          sessionStorage.setItem('pp_session_pwd', this.password);
        } catch (_) {}
        this.isLoading = false;
        this.router.navigate(['/dashboard']);
      },
      error: err => {
        this.isLoading = false;
        this.errorMessage = err.error?.detail || 'Registration failed. Email or username may already be in use.';
      }
    });
  }
}
