import { Component, inject, effect, ChangeDetectionStrategy } from '@angular/core';

import { RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from './core/services/auth.service';
import { InactivityService } from './core/services/inactivity.service';
import { SidebarService } from './core/services/sidebar.service';
import { HelpTourService } from './core/services/help-tour.service';
import { SidebarComponent } from './shared/components/sidebar/sidebar.component';
import { NavbarComponent } from './shared/components/navbar/navbar.component';
import { QuickAddModalComponent } from './shared/components/quick-add-modal/quick-add-modal.component';
import { AiModalComponent } from './shared/components/ai-modal/ai-modal.component';
import { ReceiptScannerModalComponent } from './shared/components/receipt-scanner-modal/receipt-scanner-modal.component';
import { AppConfiguratorComponent } from './shared/components/app-configurator/app-configurator.component';
import { HelpTourComponent } from './shared/components/help-tour/help-tour.component';
import { HelpNetModalComponent } from './shared/components/help-net-modal/help-net-modal.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    SidebarComponent,
    NavbarComponent,
    QuickAddModalComponent,
    AiModalComponent,
    ReceiptScannerModalComponent,
    AppConfiguratorComponent,
    HelpTourComponent,
    HelpNetModalComponent
],
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './app.css'
})
export class App {
  authService = inject(AuthService);
  inactivityService = inject(InactivityService);
  sidebarService = inject(SidebarService);
  helpTourService = inject(HelpTourService);

  readonly currentYear = new Date().getFullYear();

  showQuickAddModal = false;
  showAiModal = false;
  showReceiptScannerModal = false;

  constructor() {
    effect(() => {
      const user = this.authService.currentUser();
      const authenticated = this.authService.isAuthenticated();
      if (authenticated && user?.id) {
        this.helpTourService.checkAndStartFirstTimeTour(user.id);
      } else if (!authenticated) {
        this.helpTourService.resetSessionCheck();
      }
    });
  }

  onExpenseCreated() {
    window.location.reload();
  }
}
