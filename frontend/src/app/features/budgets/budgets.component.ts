import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { BudgetService } from '../../core/services/budget.service';
import { ExpenseService } from '../../core/services/expense.service';
import { AiService } from '../../core/services/ai.service';
import { AuthService } from '../../core/services/auth.service';
import { Budget } from '../../core/models/budget.model';
import { ExpenseCategory } from '../../core/models/expense.model';
import { SpendingInsightsResponse } from '../../core/models/ai.model';

@Component({
  selector: 'app-budgets',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './budgets.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./budgets.component.css']
})
export class BudgetsComponent implements OnInit {
  private budgetService = inject(BudgetService);
  private expenseService = inject(ExpenseService);
  private aiService = inject(AiService);
  private authService = inject(AuthService);

  budgets: Budget[] = [];
  categories: ExpenseCategory[] = [];
  insights: SpendingInsightsResponse | null = null;
  visibleRecommendations: SpendingInsightsResponse['budget_recommendations'] = [];
  isLoading = true;

  selectedMonth = new Date().toISOString().substring(0, 7); // YYYY-MM
  showModal = false;

  formCategoryId: number | null = null;
  formLimit: number | null = null;
  formThreshold = 80;
  isSaving = false;
  errorMessage = '';

  ngOnInit() {
    this.expenseService.getCategories().subscribe(cats => this.categories = cats);
    this.aiService.getInsights().subscribe(ins => {
      this.insights = ins;
      this.updateVisibleRecommendations();
    });
    this.loadBudgets();
  }

  private getDismissedStorageKey(): string {
    const uid = this.authService.currentUser()?.id || 'guest';
    return `pennypath_dismissed_rec_${uid}_${this.selectedMonth}`;
  }

  private getDismissedCategories(): Set<string> {
    if (typeof window === 'undefined') return new Set();
    try {
      const raw = localStorage.getItem(this.getDismissedStorageKey());
      const arr = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(arr) ? arr.map((x: any) => String(x).toLowerCase()) : []);
    } catch {
      return new Set();
    }
  }

  private updateVisibleRecommendations() {
    const recs = this.insights?.budget_recommendations || [];
    const dismissed = this.getDismissedCategories();
    this.visibleRecommendations = recs.filter(r => !dismissed.has((r.category || '').toLowerCase()));
  }

  loadBudgets() {
    this.isLoading = true;
    this.budgetService.getBudgets(this.selectedMonth).subscribe({
      next: data => {
        this.budgets = data;
        this.isLoading = false;
      },
      error: () => this.isLoading = false
    });
  }

  onMonthChange() {
    this.updateVisibleRecommendations();
    this.loadBudgets();
  }

  openCreateModal() {
    this.formCategoryId = null;
    this.formLimit = null;
    this.formThreshold = 80;
    this.errorMessage = '';
    this.showModal = true;
  }

  saveBudget() {
    if (!this.formLimit || this.formLimit <= 0) {
      this.errorMessage = 'Please enter a budget limit greater than 0';
      return;
    }

    this.isSaving = true;
    this.budgetService.saveBudget({
      category_id: this.formCategoryId,
      month_year: this.selectedMonth,
      amount_limit: this.formLimit,
      alert_threshold: this.formThreshold
    }).subscribe({
      next: () => {
        this.isSaving = false;
        this.showModal = false;
        this.loadBudgets();
      },
      error: err => {
        this.isSaving = false;
        this.errorMessage = err.error?.detail || 'Failed to save budget';
      }
    });
  }

  deleteBudget(id: number) {
    if (confirm('Delete this budget limit?')) {
      this.budgetService.deleteBudget(id).subscribe(() => {
        this.budgets = this.budgets.filter(b => b.id !== id);
      });
    }
  }

  applyAiRecommendation(rec: any) {
    const matched = this.categories.find(c => c.name.toLowerCase() === rec.category.toLowerCase());
    this.formCategoryId = matched ? matched.id : null;
    this.formLimit = Math.round(rec.recommended_budget);
    this.showModal = true;
  }

  dismissRecommendation(rec: any) {
    const dismissed = this.getDismissedCategories();
    dismissed.add(String(rec.category || '').toLowerCase());
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(this.getDismissedStorageKey(), JSON.stringify(Array.from(dismissed)));
      } catch (_) {}
    }
    this.updateVisibleRecommendations();
  }

  getCategoryIconName(icon?: string): string {
    if (!icon) return 'account_balance';
    const map: Record<string, string> = {
      'utensils': 'restaurant',
      'shopping-cart': 'shopping_cart',
      'home': 'home',
      'car': 'directions_car',
      'shopping-bag': 'shopping_bag',
      'film': 'movie',
      'zap': 'bolt',
      'fuel': 'local_gas_station',
      'plane': 'flight',
      'heart-pulse': 'medical_services',
      'sparkles': 'auto_awesome',
      'book-open': 'menu_book',
      'trending-up': 'trending_up',
      'more-horizontal': 'more_horiz'
    };
    return map[icon] || 'receipt_long';
  }
}
