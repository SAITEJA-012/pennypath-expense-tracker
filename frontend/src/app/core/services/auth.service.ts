import { Injectable, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { User, AuthResponse, UserUpdatePayload } from '../models/user.model';
import { invalidateCache } from './api-cache.util';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly apiUrl = environment.apiUrl;
  private readonly TOKEN_KEY = 'pennypath_token';
  private readonly USER_KEY = 'pennypath_user';

  readonly currentUser = signal<User | null>(this.getStoredUser());
  readonly token = signal<string | null>(this.getStoredToken());
  readonly isAuthenticated = computed(() => !!this.token());

  constructor(private http: HttpClient, private router: Router) {}

  private warmedUp = false;

  warmUp(): void {
    if (this.warmedUp) return;
    this.warmedUp = true;
    this.http.get(`${this.apiUrl}/health`).subscribe({ error: () => {} });
  }

  private getStoredToken(): string | null {
    return sessionStorage.getItem(this.TOKEN_KEY) || localStorage.getItem(this.TOKEN_KEY);
  }

  private getStoredUser(): User | null {
    const data = sessionStorage.getItem(this.USER_KEY) || localStorage.getItem(this.USER_KEY);
    return data ? JSON.parse(data) : null;
  }

  register(payload: { email?: string | null; username: string; full_name: string; password: string; currency_code?: string }): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.apiUrl}/auth/register`, payload).pipe(
      tap(res => this.handleAuthSuccess(res, false))
    );
  }

  login(credentials: { username: string; password: string }, rememberMe: boolean = false): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.apiUrl}/auth/login`, credentials).pipe(
      tap(res => this.handleAuthSuccess(res, rememberMe))
    );
  }

  private handleAuthSuccess(response: AuthResponse, rememberMe: boolean = false) {
    invalidateCache();
    if (rememberMe) {
      localStorage.setItem(this.TOKEN_KEY, response.access_token);
      localStorage.setItem(this.USER_KEY, JSON.stringify(response.user));
      sessionStorage.removeItem(this.TOKEN_KEY);
      sessionStorage.removeItem(this.USER_KEY);
    } else {
      sessionStorage.setItem(this.TOKEN_KEY, response.access_token);
      sessionStorage.setItem(this.USER_KEY, JSON.stringify(response.user));
      localStorage.removeItem(this.TOKEN_KEY);
      localStorage.removeItem(this.USER_KEY);
    }
    this.token.set(response.access_token);
    this.currentUser.set(response.user);
  }

  logout() {
    invalidateCache();
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.USER_KEY);
    sessionStorage.removeItem(this.TOKEN_KEY);
    sessionStorage.removeItem(this.USER_KEY);
    this.token.set(null);
    this.currentUser.set(null);
    this.router.navigate(['/login']);
  }

  private syncStoredUser(user: User) {
    if (sessionStorage.getItem(this.TOKEN_KEY)) {
      sessionStorage.setItem(this.USER_KEY, JSON.stringify(user));
    } else {
      localStorage.setItem(this.USER_KEY, JSON.stringify(user));
    }
    this.currentUser.set(user);
  }

  fetchProfile(): Observable<User> {
    return this.http.get<User>(`${this.apiUrl}/auth/me`).pipe(
      tap(user => this.syncStoredUser(user))
    );
  }

  updateProfile(data: UserUpdatePayload): Observable<User> {
    return this.http.put<User>(`${this.apiUrl}/users/profile`, data).pipe(
      tap(updated => this.syncStoredUser(updated))
    );
  }

  forgotPassword(email: string): Observable<{ message: string; reset_token?: string }> {
    return this.http.post<{ message: string; reset_token?: string }>(`${this.apiUrl}/auth/forgot-password`, { email });
  }

  resetPassword(payload: { token: string; new_password: string }): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.apiUrl}/auth/reset-password`, payload);
  }
}
