import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from './core/services/auth.service';
import { InactivityService } from './core/services/inactivity.service';
import { SidebarService } from './core/services/sidebar.service';
import { SidebarComponent } from './shared/components/sidebar/sidebar.component';
import { NavbarComponent } from './shared/components/navbar/navbar.component';
import { QuickAddModalComponent } from './shared/components/quick-add-modal/quick-add-modal.component';
import { AiModalComponent } from './shared/components/ai-modal/ai-modal.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    CommonModule,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    SidebarComponent,
    NavbarComponent,
    QuickAddModalComponent,
    AiModalComponent
  ],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  authService = inject(AuthService);
  inactivityService = inject(InactivityService);
  sidebarService = inject(SidebarService);

  readonly currentYear = new Date().getFullYear();

  showQuickAddModal = false;
  showAiModal = false;

  onExpenseCreated() {
    window.location.reload();
  }
}
