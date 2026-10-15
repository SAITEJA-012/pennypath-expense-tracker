import { Component, EventEmitter, Output, inject, OnInit, HostListener, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ThemeService } from '../../../core/services/theme.service';
import { SidebarService } from '../../../core/services/sidebar.service';
import { GroupService } from '../../../core/services/group.service';
import { TripService } from '../../../core/services/trip.service';
import { ExpenseService } from '../../../core/services/expense.service';
import { Group } from '../../../core/models/group.model';
import { Trip } from '../../../core/models/trip.model';
import { Expense } from '../../../core/models/expense.model';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './navbar.component.html',
  styleUrls: ['./navbar.component.css']
})
export class NavbarComponent implements OnInit {
  authService = inject(AuthService);
  notificationService = inject(NotificationService);
  themeService = inject(ThemeService);
  sidebarService = inject(SidebarService);
  private groupService = inject(GroupService);
  private tripService = inject(TripService);
  private expenseService = inject(ExpenseService);
  private router = inject(Router);
  private elementRef = inject(ElementRef);

  @Output() openAddExpense = new EventEmitter<void>();
  @Output() openAiEntry = new EventEmitter<void>();

  showNotifications = false;

  // Search State
  searchQuery = '';
  showSearchResults = false;
  allGroups: Group[] = [];
  allTrips: Trip[] = [];
  allExpenses: Expense[] = [];

  matchingGroups: Group[] = [];
  matchingTrips: Trip[] = [];
  matchingExpenses: Expense[] = [];

  ngOnInit() {
    this.notificationService.loadNotifications().subscribe();
    this.refreshSearchData();
  }

  refreshSearchData() {
    if (this.authService.isAuthenticated()) {
      this.groupService.getGroups().subscribe(groups => this.allGroups = groups || []);
      this.tripService.getTrips().subscribe(trips => this.allTrips = trips || []);
      this.expenseService.getExpenses({ limit: 100 }).subscribe(exp => this.allExpenses = exp || []);
    }
  }

  toggleNotifications(event?: MouseEvent) {
    if (event) {
      event.stopPropagation();
    }
    this.showNotifications = !this.showNotifications;
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent) {
    const target = event.target as HTMLElement;

    // Notification outside click
    if (this.showNotifications) {
      const notifWrapper = this.elementRef.nativeElement.querySelector('.notification-wrapper');
      if (notifWrapper && !notifWrapper.contains(target)) {
        this.showNotifications = false;
      }
    }

    // Search outside click
    if (this.showSearchResults) {
      const searchWrapper = this.elementRef.nativeElement.querySelector('.search-container');
      if (searchWrapper && !searchWrapper.contains(target)) {
        this.showSearchResults = false;
      }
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

  onSearchFocus() {
    this.refreshSearchData();
    if (this.searchQuery.trim()) {
      this.performFilter();
    }
  }

  onSearchInput(event: Event) {
    const input = event.target as HTMLInputElement;
    this.searchQuery = input.value;
    this.performFilter();
  }

  private performFilter() {
    const q = this.searchQuery.trim().toLowerCase();
    if (!q) {
      this.matchingGroups = [];
      this.matchingTrips = [];
      this.matchingExpenses = [];
      this.showSearchResults = false;
      return;
    }

    this.matchingGroups = this.allGroups.filter(g =>
      g.name.toLowerCase().includes(q) || (g.description && g.description.toLowerCase().includes(q))
    ).slice(0, 5);

    this.matchingTrips = this.allTrips.filter(t =>
      t.name.toLowerCase().includes(q) || (t.destination && t.destination.toLowerCase().includes(q))
    ).slice(0, 5);

    this.matchingExpenses = this.allExpenses.filter(e =>
      e.title.toLowerCase().includes(q) || (e.merchant && e.merchant.toLowerCase().includes(q))
    ).slice(0, 5);

    this.showSearchResults = true;
  }

  onSearchEnter() {
    if (this.matchingGroups.length > 0) {
      this.selectGroup(this.matchingGroups[0]);
    } else if (this.matchingTrips.length > 0) {
      this.selectTrip(this.matchingTrips[0]);
    } else if (this.searchQuery.trim()) {
      this.router.navigate(['/expenses'], { queryParams: { search: this.searchQuery.trim() } });
      this.showSearchResults = false;
    }
  }

  selectGroup(g: Group) {
    this.showSearchResults = false;
    this.searchQuery = '';
    this.router.navigate(['/groups', g.id]);
  }

  selectTrip(t: Trip) {
    this.showSearchResults = false;
    this.searchQuery = '';
    this.router.navigate(['/trips', t.id]);
  }

  selectExpense(e: Expense) {
    this.showSearchResults = false;
    this.searchQuery = '';
    this.router.navigate(['/expenses'], { queryParams: { search: e.title } });
  }

  get totalSearchResults(): number {
    return this.matchingGroups.length + this.matchingTrips.length + this.matchingExpenses.length;
  }
}
