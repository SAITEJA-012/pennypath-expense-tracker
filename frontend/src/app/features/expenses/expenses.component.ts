import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ExpenseService } from '../../core/services/expense.service';
import { AuthService } from '../../core/services/auth.service';
import { Expense, ExpenseCategory } from '../../core/models/expense.model';

@Component({
  selector: 'app-expenses',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './expenses.component.html',
  styleUrls: ['./expenses.component.css']
})
export class ExpensesComponent implements OnInit {
  expenseService = inject(ExpenseService);
  authService = inject(AuthService);
  private route = inject(ActivatedRoute);

  expenses: Expense[] = [];
  categories: ExpenseCategory[] = [];
  isLoading = true;

  // Filter states
  filterTab: 'ALL' | 'PERSONAL' | 'SHARED' = 'ALL';
  selectedCategory: number | null = null;
  searchQuery = '';
  startDate = '';
  endDate = '';

  // Selected expense for details or delete
  selectedExpense: Expense | null = null;
  showReceiptModal = false;
  receiptModalUrl = '';

  ngOnInit() {
    this.route.queryParams.subscribe(params => {
      if (params['search']) this.searchQuery = params['search'];
      if (params['category']) this.selectedCategory = Number(params['category']);
      this.loadCategories();
      this.loadExpenses();
    });
  }

  loadCategories() {
    this.expenseService.getCategories().subscribe(cats => this.categories = cats);
  }

  loadExpenses() {
    this.isLoading = true;
    const personalOnly = this.filterTab === 'PERSONAL';

    this.expenseService.getExpenses({
      personalOnly: personalOnly,
      categoryId: this.selectedCategory || undefined,
      search: this.searchQuery.trim() || undefined,
      startDate: this.startDate ? new Date(this.startDate).toISOString() : undefined,
      endDate: this.endDate ? new Date(this.endDate).toISOString() : undefined
    }).subscribe({
      next: data => {
        if (this.filterTab === 'SHARED') {
          this.expenses = data.filter(e => e.group_id || e.trip_id);
        } else {
          this.expenses = data;
        }
        this.isLoading = false;
      },
      error: () => this.isLoading = false
    });
  }

  setTab(tab: 'ALL' | 'PERSONAL' | 'SHARED') {
    this.filterTab = tab;
    this.loadExpenses();
  }

  deleteExpense(id: number) {
    if (confirm('Are you sure you want to delete this expense?')) {
      this.expenseService.deleteExpense(id).subscribe(() => {
        this.expenses = this.expenses.filter(e => e.id !== id);
      });
    }
  }

  viewReceipt(url: string) {
    this.receiptModalUrl = url;
    this.showReceiptModal = true;
  }

  exportCsv() {
    window.open(this.expenseService.exportCsvUrl(), '_blank');
  }

  getTotalAmount(): number {
    return this.expenses.reduce((sum, e) => sum + Number(e.amount), 0);
  }
}
