import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { BudgetService } from '../../core/services/budget.service';
import { ExpenseService } from '../../core/services/expense.service';
import { AiService } from '../../core/services/ai.service';
import { Budget } from '../../core/models/budget.model';
import { ExpenseCategory } from '../../core/models/expense.model';
import { SpendingInsightsResponse } from '../../core/models/ai.model';

@Component({
  selector: 'app-budgets',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './budgets.component.html',
  styleUrls: ['./budgets.component.css']
})
export class BudgetsComponent implements OnInit {
  private budgetService = inject(BudgetService);
  private expenseService = inject(ExpenseService);
  private aiService = inject(AiService);

  budgets: Budget[] = [];
  categories: ExpenseCategory[] = [];
  insights: SpendingInsightsResponse | null = null;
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
    this.aiService.getInsights().subscribe(ins => this.insights = ins);
    this.loadBudgets();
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
}
