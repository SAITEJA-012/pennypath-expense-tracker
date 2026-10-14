import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { NotificationItem } from '../models/notification.model';

@Injectable({
  providedIn: 'root'
})
export class NotificationService {
  private readonly apiUrl = 'http://localhost:8000/api/notifications';
  readonly notifications = signal<NotificationItem[]>([]);
  readonly unreadCount = signal<number>(0);

  constructor(private http: HttpClient) {}

  loadNotifications(): Observable<NotificationItem[]> {
    return this.http.get<NotificationItem[]>(this.apiUrl).pipe(
      tap(items => {
        this.notifications.set(items);
        this.unreadCount.set(items.filter(i => !i.is_read).length);
      })
    );
  }

  markAsRead(id: number): Observable<NotificationItem> {
    return this.http.patch<NotificationItem>(`${this.apiUrl}/${id}/read`, {}).pipe(
      tap(() => this.loadNotifications().subscribe())
    );
  }

  markAllAsRead(): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.apiUrl}/read-all`, {}).pipe(
      tap(() => this.loadNotifications().subscribe())
    );
  }
}
