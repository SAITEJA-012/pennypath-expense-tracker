import { Injectable, signal } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class SidebarService {
  // Check local storage for initial collapsed preference
  private storageKey = 'expensemate_sidebar_collapsed';
  collapsed = signal<boolean>(localStorage.getItem(this.storageKey) === 'true');

  toggle() {
    this.collapsed.update(current => {
      const next = !current;
      try {
        localStorage.setItem(this.storageKey, String(next));
      } catch (e) {
        // Handle private browsing or storage disabled
      }
      return next;
    });
  }

  setCollapsed(value: boolean) {
    this.collapsed.set(value);
    try {
      localStorage.setItem(this.storageKey, String(value));
    } catch (e) {}
  }
}
