import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { ThemeService } from '../../../core/services/theme.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './login.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./login.component.css']
})
export class LoginComponent implements OnInit {
  private authService = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  themeService = inject(ThemeService);

  username = '';
  password = '';
  showPassword = false;
  rememberMe = false;
  isLoading = false;
  errorMessage = '';
  infoMessage = '';
  readonly currentYear = new Date().getFullYear();

  ngOnInit() {
    this.authService.warmUp();
    if (this.route.snapshot.queryParamMap.get('reason') === 'inactivity') {
      this.infoMessage = 'Your session timed out due to 20 minutes of inactivity. Please sign in again.';
    }
  }

  login() {
    if (!this.username.trim() || !this.password) {
      this.errorMessage = 'Please enter both username and password';
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';

    this.authService.login({
      username: this.username.trim(),
      password: this.password
    }, this.rememberMe).subscribe({
      next: () => {
        try {
          sessionStorage.setItem('pp_session_pwd', this.password);
        } catch (_) {}
        this.isLoading = false;
        this.router.navigate(['/dashboard']);
      },
      error: err => {
        this.isLoading = false;
        this.errorMessage = err.error?.detail || 'Invalid username or password';
      }
    });
  }

  loginDemo(demoUsername: string) {
    this.username = demoUsername;
    this.password = 'Demo@1234';
    this.rememberMe = false;
    this.login();
  }
}
