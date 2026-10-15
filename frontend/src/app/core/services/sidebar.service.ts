import { Injectable, signal } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class SidebarService {
  private storageKey = 'expensemate_sidebar_collapsed';

  // Desktop collapse state (icons-only rail)
  collapsed = signal<boolean>(localStorage.getItem(this.storageKey) === 'true');

  // Mobile drawer open/close state
  mobileOpen = signal<boolean>(false);

  toggle() {
    this.collapsed.update(current => {
      const next = !current;
      try {
        localStorage.setItem(this.storageKey, String(next));
      } catch (e) {}
      return next;
    });
  }

  setCollapsed(value: boolean) {
    this.collapsed.set(value);
    try {
      localStorage.setItem(this.storageKey, String(value));
    } catch (e) {}
  }

  toggleMobile() {
    this.mobileOpen.update(v => !v);
  }

  openMobile() {
    this.mobileOpen.set(true);
  }

  closeMobile() {
    this.mobileOpen.set(false);
  }
}
