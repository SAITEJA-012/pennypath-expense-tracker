import { Component, EventEmitter, Output, inject, ChangeDetectionStrategy } from '@angular/core';

import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { ThemeService } from '../../../core/services/theme.service';
import { SidebarService } from '../../../core/services/sidebar.service';
import { HelpTourService } from '../../../core/services/help-tour.service';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './sidebar.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./sidebar.component.css']
})
export class SidebarComponent {
  authService = inject(AuthService);
  themeService = inject(ThemeService);
  sidebarService = inject(SidebarService);
  helpTourService = inject(HelpTourService);

  @Output() openAddExpense = new EventEmitter<void>();
  @Output() openAiEntry = new EventEmitter<void>();
  @Output() openReceiptScanner = new EventEmitter<void>();

  toggleSidebar() {
    this.sidebarService.toggle();
  }

  onNavClick() {
    if (typeof window !== 'undefined' && window.innerWidth <= 1024) {
      this.sidebarService.closeMobile();
    }
  }

  triggerQuickAction(action: 'add' | 'ai' | 'scan' | 'help') {
    this.onNavClick();
    if (action === 'add') this.openAddExpense.emit();
    else if (action === 'ai') this.openAiEntry.emit();
    else if (action === 'scan') this.openReceiptScanner.emit();
    else if (action === 'help') this.helpTourService.toggleHelpNet();
  }

  logout() {
    this.authService.logout();
  }
}
