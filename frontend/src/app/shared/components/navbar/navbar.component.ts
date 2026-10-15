import { Component, EventEmitter, Output, inject, OnInit, HostListener, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ThemeService } from '../../../core/services/theme.service';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './navbar.component.html',
  styleUrls: ['./navbar.component.css']
})
export class NavbarComponent implements OnInit {
  authService = inject(AuthService);
  notificationService = inject(NotificationService);
  themeService = inject(ThemeService);
  private router = inject(Router);
  private elementRef = inject(ElementRef);

  @Output() openAddExpense = new EventEmitter<void>();
  @Output() openAiEntry = new EventEmitter<void>();

  showNotifications = false;

  ngOnInit() {
    this.notificationService.loadNotifications().subscribe();
  }

  toggleNotifications(event?: MouseEvent) {
    if (event) {
      event.stopPropagation();
    }
    this.showNotifications = !this.showNotifications;
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent) {
    if (!this.showNotifications) return;
    const target = event.target as HTMLElement;
    const wrapper = this.elementRef.nativeElement.querySelector('.notification-wrapper');
    if (wrapper && !wrapper.contains(target)) {
      this.showNotifications = false;
    }
  }

  markAllRead() {
    this.notificationService.markAllAsRead().subscribe();
  }

  onNotificationClick(notif: any) {
    this.notificationService.markAsRead(notif.id).subscribe();
    if (notif.link) {
      this.showNotifications = false;
      this.router.navigateByUrl(notif.link);
    }
  }

  onSearch(event: Event) {
    const input = event.target as HTMLInputElement;
    const query = input.value.trim();
    if (query) {
      this.router.navigate(['/expenses'], { queryParams: { search: query } });
    }
  }
}
