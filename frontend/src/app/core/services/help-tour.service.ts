import { Injectable, signal } from '@angular/core';

export interface TourStep {
  id: string;
  selector: string;
  fallbackSelector?: string;
  icon: string;
  title: string;
  description: string;
  hint: string;
}

export const PENNYPATH_TOUR_STEPS: TourStep[] = [
  {
    id: 'sidebar',
    selector: '[data-tour="sidebar"]',
    fallbackSelector: '.mobile-menu-btn',
    icon: 'view_sidebar',
    title: 'This is Your Navigation Sidebar',
    description:
      'Use this sidebar to jump between Dashboard, My Expenses, Sharing (Rooms & Groups), Settlements, Budgets, Reports & Analytics, and Profile & Settings.',
    hint: 'Click the PennyPath logo anytime to collapse or expand the menu.'
  },
  {
    id: 'quick-actions',
    selector: '[data-tour="quick-actions"]',
    icon: 'bolt',
    title: 'These Are Quick Expense Actions',
    description:
      'Log bills in seconds: use Scan Bill to extract items from a receipt image, AI Magic Entry to type natural phrases like "Dinner 450", or + Add Expense for manual entry.',
    hint: 'Available from every page right in the top bar.'
  },
  {
    id: 'summary-cards',
    selector: '[data-tour="summary-cards"]',
    fallbackSelector: 'a[routerLink="/dashboard"]',
    icon: 'dashboard',
    title: 'This Is Your Dashboard Snapshot',
    description:
      'Track Spent This Month (your personal spend plus only your split share from shared groups), Remaining Budget, You Owe Others, and You Are Owed at a glance.',
    hint: 'Values update live whenever you log a bill or record a settlement.'
  },
  {
    id: 'expenses',
    selector: 'a[routerLink="/expenses"]',
    fallbackSelector: '[data-tour="mobile-expenses"]',
    icon: 'calendar_month',
    title: 'This Is My Expenses (Personal + Your Splits)',
    description:
      'View your spending in Calendar, Daily CashBook Ledger, or Table mode. Group bills show ONLY your personal split share here—never other roommates’ shares.',
    hint: 'Switch views or filter All, Personal, and Shared anytime.'
  },
  {
    id: 'sharing',
    selector: 'a[routerLink="/groups"]',
    fallbackSelector: '[data-tour="mobile-sharing"]',
    icon: 'groups',
    title: 'This Is Sharing & Room Workspaces',
    description:
      'Create a Room or Group, share its invite passkey, and split bills Equally, by Exact amounts, Percentages, or Shares. Personal expenses never appear inside group rooms.',
    hint: 'Balances settle automatically so everyone knows who owes whom.'
  },
  {
    id: 'analytics',
    selector: 'a[routerLink="/analytics"]',
    icon: 'bar_chart',
    title: 'This Is Reports & Analytics',
    description:
      'Use the Report Type dropdown (LOV) to switch between Individual Report and Group Report, and pick any Particular Date or Custom Date Range with CSV export.',
    hint: 'Daily charts appear automatically for short or single-day filters.'
  },
  {
    id: 'theme-config',
    selector: '[data-tour="theme-config"]',
    icon: 'palette',
    title: 'This Is Theme Configurator',
    description:
      'Customize Primary Colors, Surface Colors, UI Presets (Aura, Material, Lara, Nora), and Ripple Effects live without dimming the page behind it.',
    hint: 'Preferences are saved automatically in your browser.'
  },
  {
    id: 'help-net',
    selector: '[data-tour="help-net"]',
    icon: 'help',
    title: 'This Is Help Net (Full User Manual)',
    description:
      'Click Help Net beside Theme Configurator anytime to search the complete step-by-step PennyPath guide or replay these first-time help suggestions.',
    hint: 'You are all set—enjoy tracking effortlessly!'
  }
];

@Injectable({
  providedIn: 'root'
})
export class HelpTourService {
  private readonly TOUR_PREFIX = 'pennypath_tour_seen_';

  readonly isHelpNetOpen = signal<boolean>(false);
  readonly isTourActive = signal<boolean>(false);
  readonly currentStepIndex = signal<number>(0);
  readonly steps = PENNYPATH_TOUR_STEPS;

  private activeUserId: number | null = null;
  private tourAutoCheckedForUserId: number | null = null;

  openHelpNet() {
    this.isHelpNetOpen.set(true);
  }

  closeHelpNet() {
    this.isHelpNetOpen.set(false);
  }

  toggleHelpNet() {
    this.isHelpNetOpen.set(!this.isHelpNetOpen());
  }

  checkAndStartFirstTimeTour(userId: number | undefined | null) {
    if (!userId || typeof window === 'undefined') return;
    this.activeUserId = userId;
    if (this.tourAutoCheckedForUserId === userId) return;
    this.tourAutoCheckedForUserId = userId;

    const seen = localStorage.getItem(`${this.TOUR_PREFIX}${userId}`);
    if (seen !== 'true') {
      setTimeout(() => {
        if (!this.isHelpNetOpen()) {
          this.currentStepIndex.set(0);
          this.isTourActive.set(true);
        }
      }, 450);
    }
  }

  startTour(userId?: number | null) {
    if (userId) this.activeUserId = userId;
    this.isHelpNetOpen.set(false);
    this.currentStepIndex.set(0);
    this.isTourActive.set(true);
  }

  nextStep() {
    if (this.currentStepIndex() < this.steps.length - 1) {
      this.currentStepIndex.set(this.currentStepIndex() + 1);
    } else {
      this.completeTour();
    }
  }

  prevStep() {
    if (this.currentStepIndex() > 0) {
      this.currentStepIndex.set(this.currentStepIndex() - 1);
    }
  }

  goToStep(idx: number) {
    if (idx >= 0 && idx < this.steps.length) {
      this.currentStepIndex.set(idx);
    }
  }

  completeTour() {
    this.isTourActive.set(false);
    if (this.activeUserId && typeof window !== 'undefined') {
      localStorage.setItem(`${this.TOUR_PREFIX}${this.activeUserId}`, 'true');
    }
  }

  resetSessionCheck() {
    this.activeUserId = null;
    this.tourAutoCheckedForUserId = null;
    this.isTourActive.set(false);
    this.isHelpNetOpen.set(false);
  }
}
