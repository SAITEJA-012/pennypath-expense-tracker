import { Injectable, NgZone, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';

@Injectable({
  providedIn: 'root'
})
export class InactivityService {
  private authService = inject(AuthService);
  private router = inject(Router);
  private ngZone = inject(NgZone);

  // 20 minutes in milliseconds
  private readonly INACTIVITY_LIMIT_MS = 20 * 60 * 1000;
  private lastActivityTimestamp = Date.now();
  private checkIntervalId: any = null;
  private isListening = false;

  constructor() {
    this.init();
  }

  private init() {
    // Only listen when in browser
    if (typeof window === 'undefined') return;

    this.resetTimer();

    // Attach listeners outside Angular zone to avoid triggering change detection on every mouse move
    this.ngZone.runOutsideAngular(() => {
      const activityEvents = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'click'];
      activityEvents.forEach(evt => {
        window.addEventListener(evt, () => this.recordActivity(), { passive: true });
      });

      // Periodic check every 30 seconds
      this.checkIntervalId = setInterval(() => {
        this.checkInactivity();
      }, 30 * 1000);
    });

    this.isListening = true;
  }

  private recordActivity() {
    this.lastActivityTimestamp = Date.now();
  }

  public resetTimer() {
    this.lastActivityTimestamp = Date.now();
  }

  private checkInactivity() {
    // If not authenticated, no need to auto-logout
    if (!this.authService.isAuthenticated()) {
      return;
    }

    const elapsed = Date.now() - this.lastActivityTimestamp;
    if (elapsed >= this.INACTIVITY_LIMIT_MS) {
      // Run logout inside Angular zone so Router navigation and state updates trigger UI properly
      this.ngZone.run(() => {
        console.warn('User session timed out due to 20 minutes of UI inactivity.');
        this.authService.logout();
        this.router.navigate(['/login'], { queryParams: { reason: 'inactivity' } });
      });
    }
  }
}
