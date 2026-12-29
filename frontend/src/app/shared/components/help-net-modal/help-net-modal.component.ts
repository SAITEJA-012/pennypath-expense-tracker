import { Component, inject, ChangeDetectionStrategy } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { AuthService } from '../../../core/services/auth.service';
import { HelpTourService } from '../../../core/services/help-tour.service';

export interface DocStep {
  title: string;
  detail: string;
}

export interface DocSection {
  id: string;
  icon: string;
  title: string;
  summary: string;
  steps: DocStep[];
  tip: string;
}

const HELP_NET_SECTIONS: DocSection[] = [
  {
    id: 'getting-started',
    icon: 'rocket_launch',
    title: '1. Getting Started & Demo Accounts',
    summary: 'Sign in with your own account or explore PennyPath immediately using pre-populated dummy demo accounts.',
    steps: [
      { title: 'Step 1: Open the Login Screen', detail: 'Enter your registered username and password and click Sign In, or click Sign up to create a new account.' },
      { title: 'Step 2: Try a Dummy Demo User', detail: 'Click "Try Demo User (Alex Rivera)" on the login screen (or switch to Priya Sharma / Rohan Verma) to explore realistic expenses, shared rooms, settlements, budgets, and reports.' },
      { title: 'Step 3: First-Time Help Suggestions', detail: 'The very first time a user logs in, PennyPath launches an 8-step interactive walkthrough pointing out each part of the app. You can replay it anytime from Help Net.' },
      { title: 'Step 4: Password Recovery', detail: 'If you forget your password, click "Forgot password?" on the login page to reset it securely.' }
    ],
    tip: 'Personal data is private to your account; your login username is only visible inside Profile & Settings.'
  },
  {
    id: 'dashboard',
    icon: 'dashboard',
    title: '2. Dashboard & AI Financial Health',
    summary: 'Monitor your monthly spend, remaining budget, balances owed, and AI health insights in one view.',
    steps: [
      { title: 'Step 1: Check Your 4 KPI Summary Cards', detail: 'View Spent This Month (your personal spend plus only your split share from groups), Remaining Budget, You Owe Others, and You Are Owed.' },
      { title: 'Step 2: Review AI Financial Health Score', detail: 'Check your 0–100 Health Score badge and read actionable insights generated from your spending trends and category mix.' },
      { title: 'Step 3: Inspect Visual Charts', detail: 'Use the Category Breakdown donut (toggle Amount or Count) and the 6-Month Spending Trend bar chart (Personal vs. Group splits).' },
      { title: 'Step 4: Jump to Recent Activity', detail: 'Review recent transactions or click "View All" to open My Expenses, or use the top navbar to log new expenses anytime.' }
    ],
    tip: 'Dashboard totals count ONLY your personal expenses and your individual split share from group bills.'
  },
  {
    id: 'quick-entry',
    icon: 'add_circle',
    title: '3. Adding Expenses (Manual, AI Magic & Scanner)',
    summary: 'Log expenses in three fast ways from the top bar on any screen.',
    steps: [
      { title: 'Step 1: Manual Quick Add (+ Add Expense)', detail: 'Click + Add Expense in the top navbar, enter Title, Amount, Date, Category, Merchant/Notes, and choose Personal or a Shared Group.' },
      { title: 'Step 2: AI Magic Entry', detail: 'Click AI Magic Entry and type a natural sentence like "Paid 450 for coffee and snacks today". PennyPath extracts the amount, category, and date for you to confirm.' },
      { title: 'Step 3: Scan Bill (Receipt OCR)', detail: 'Click Scan Bill, upload a receipt image or use your camera, let OCR extract the merchant, total, and date, and save directly as an expense.' }
    ],
    tip: 'Personal expenses logged without selecting a group stay strictly private and never appear in any group room.'
  },
  {
    id: 'my-expenses',
    icon: 'receipt_long',
    title: '4. My Expenses (Calendar, Ledger & Table)',
    summary: 'Explore your individual spending across three synchronized views and export statements.',
    steps: [
      { title: 'Step 1: Switch View Modes', detail: 'Use the top toggle to switch between Calendar (daily dot summary & selected day details), Ledger (Daily CashBook with In/Out totals), and Table (full searchable grid).' },
      { title: 'Step 2: Understand Split Calculation', detail: 'If a group bill was ₹1,800 split 3 ways, My Expenses counts ONLY your ₹600 split share (shown with the total bill hint) in totals and summaries.' },
      { title: 'Step 3: Filter & Search', detail: 'Filter by All, Personal, or Shared tabs, select a Category, adjust the month/year period, or search by title/merchant.' },
      { title: 'Step 4: Export Records', detail: 'Use the Export (CSV) or PDF buttons to download your filtered expense records.' }
    ],
    tip: 'Click any date on the Calendar grid to inspect all personal expenses and shared splits on that specific day.'
  },
  {
    id: 'sharing',
    icon: 'groups',
    title: '5. Sharing & Group Workspaces',
    summary: 'Create rooms or shared groups, invite members via passkey, and split bills fairly.',
    steps: [
      { title: 'Step 1: Create or Join a Group', detail: 'Open Sharing in the sidebar. Click + Create Workspace (Room/Group, target member count) OR click Join via Passkey and enter the invite code shared with you.' },
      { title: 'Step 2: Invite Roommates or Friends', detail: 'Inside a workspace, copy the Passkey/Invite Code from the header and share it with members so they can join seamlessly.' },
      { title: 'Step 3: Add a Shared Expense & Choose Split Method', detail: 'Click + Add Shared Expense, choose who paid, select participating members, and split via Equal, Exact Amounts, Percentage (%), or Shares.' },
      { title: 'Step 4: Inspect Member Balances', detail: 'Click any member card to inspect Total Paid, Fair Share, and Net Balance (Gets Back vs. Owes).' }
    ],
    tip: 'Expenses added inside a group automatically appear in the group room AND each split participant’s My Expenses tab.'
  },
  {
    id: 'settlements',
    icon: 'handshake',
    title: '6. Settlements & Payment Proofs',
    summary: 'Clear group balances cleanly and attach payment reference screenshots.',
    steps: [
      { title: 'Step 1: Review Suggested or Pending Balances', detail: 'Open Settlements (or click Settle Up inside a group workspace) to see exactly who owes whom.' },
      { title: 'Step 2: Record a Settlement Payment', detail: 'Click Record Settlement, select the Payer, Payee, Amount, Group scope, and Payment Method (UPI, Cash, Bank Transfer).' },
      { title: 'Step 3: Attach Screenshot Proof (Optional)', detail: 'Upload a payment confirmation screenshot and add a proof note; recipients can click "View Screenshot" anytime in the table.' }
    ],
    tip: 'Completed settlements automatically update group net balances and dashboard "You Owe / You Are Owed" cards.'
  },
  {
    id: 'budgets',
    icon: 'account_balance_wallet',
    title: '7. Budgets & Spending Limits',
    summary: 'Set monthly caps globally or per category and monitor utilization alerts.',
    steps: [
      { title: 'Step 1: Set an Overall Monthly Budget', detail: 'Go to Budgets, click Set / Add Budget, leave Category as "Overall Monthly", and enter your monthly limit.' },
      { title: 'Step 2: Add Category Budgets', detail: 'Create separate budgets for Food & Dining, Groceries, Travel, or Entertainment with custom alert thresholds (e.g., 80%).' },
      { title: 'Step 3: Monitor Progress Bars', detail: 'Watch real-time utilization bars turn amber near threshold or rose if exceeded, synced automatically with your Dashboard Remaining Budget.' }
    ],
    tip: 'Budget calculations use your actual individual spend (personal + your split share of shared bills).'
  },
  {
    id: 'analytics',
    icon: 'bar_chart',
    title: '8. Reports & Analytics (Individual vs. Group & Custom Dates)',
    summary: 'Generate tailored Individual or Group reports for any specific day, custom date range, or preset period.',
    steps: [
      { title: 'Step 1: Select Report Type (LOV)', detail: 'Choose "Individual Report (Personal + My Splits)" for your personal finances, or "Group Report (Shared Workspaces)" for shared rooms.' },
      { title: 'Step 2: Select a Specific Group (When Group Report is Selected)', detail: 'Use the Group LOV to analyze "All My Groups" combined or drill into one specific workspace.' },
      { title: 'Step 3: Pick Particular Date, Custom Range, or Presets', detail: 'Click "Particular Date" to inspect a single calendar day, "Custom Range" for From–To dates, or quick pills (1M, 3M, 6M, 1Y, All Time).' },
      { title: 'Step 4: Export CSV Report', detail: 'Click Download CSV Report to export KPIs, category summaries, and itemized transactions for the selected scope and date.' }
    ],
    tip: 'When Particular Date or a short range (<= 35 days) is chosen, Spending Evolution automatically switches to daily bars.'
  },
  {
    id: 'customization',
    icon: 'palette',
    title: '9. Theme Configurator & Profile Settings',
    summary: 'Personalize colors, surfaces, UI presets, ripple animations, currency, and password.',
    steps: [
      { title: 'Step 1: Open Theme Configurator', detail: 'Click the Palette icon beside Help Net in the top navbar. The screen behind stays crystal clear so you can preview changes live.' },
      { title: 'Step 2: Customize Colors, Surface, Preset & Ripple', detail: 'Pick from 17 Primary Colors, 5 Surface Colors (Slate, Gray, Zinc, Neutral, Stone), 4 UI Presets (Aura, Material, Lara, Nora), and toggle Ripple Effect.' },
      { title: 'Step 3: Manage Profile, Currency & Password', detail: 'Open Profile & Settings in the sidebar to edit your Full Name, choose your Preferred Currency, check your account details, or change your Password.' }
    ],
    tip: 'All Theme Configurator preferences persist automatically in your browser across sessions.'
  }
];

@Component({
  selector: 'app-help-net-modal',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './help-net-modal.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./help-net-modal.component.css']
})
export class HelpNetModalComponent {
  readonly helpTourService = inject(HelpTourService);
  private readonly authService = inject(AuthService);

  readonly allSections = HELP_NET_SECTIONS;
  filteredSections: DocSection[] = HELP_NET_SECTIONS;
  selectedSection: DocSection = HELP_NET_SECTIONS[0];
  searchQuery = '';

  selectSection(section: DocSection) {
    this.selectedSection = section;
  }

  onSearchChange() {
    const q = this.searchQuery.trim().toLowerCase();
    if (!q) {
      this.filteredSections = this.allSections;
    } else {
      this.filteredSections = this.allSections.filter(
        sec =>
          sec.title.toLowerCase().includes(q) ||
          sec.summary.toLowerCase().includes(q) ||
          sec.tip.toLowerCase().includes(q) ||
          sec.steps.some(st => st.title.toLowerCase().includes(q) || st.detail.toLowerCase().includes(q))
      );
    }
    if (this.filteredSections.length > 0 && !this.filteredSections.some(s => s.id === this.selectedSection.id)) {
      this.selectedSection = this.filteredSections[0];
    }
  }

  replayTour() {
    const uid = this.authService.currentUser()?.id;
    this.helpTourService.startTour(uid);
  }

  close() {
    this.helpTourService.closeHelpNet();
  }
}
