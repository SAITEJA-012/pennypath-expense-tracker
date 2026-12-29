import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { TripService } from '../../../core/services/trip.service';
import { ExpenseService } from '../../../core/services/expense.service';
import { SettlementService } from '../../../core/services/settlement.service';
import { AuthService } from '../../../core/services/auth.service';
import { Trip } from '../../../core/models/trip.model';
import { Expense, ExpenseCategory } from '../../../core/models/expense.model';
import { GroupBalanceSummary, SuggestedTransfer } from '../../../core/models/settlement.model';

@Component({
  selector: 'app-trip-detail',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './trip-detail.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./trip-detail.component.css']
})
export class TripDetailComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private tripService = inject(TripService);
  private expenseService = inject(ExpenseService);
  private settlementService = inject(SettlementService);
  authService = inject(AuthService);

  tripId!: number;
  trip: Trip | null = null;
  balances: GroupBalanceSummary | null = null;
  expenses: Expense[] = [];
  categories: ExpenseCategory[] = [];
  isLoading = true;

  activeTab: 'BALANCES' | 'EXPENSES' | 'TRAVELERS' = 'BALANCES';

  showAddExpenseModal = false;
  showSettleModal = false;

  // Add Expense form
  expenseTitle = '';
  expenseAmount: number | null = null;
  expenseCategoryId: number | null = null;
  expensePayerId: number | null = null;
  expenseSplitMethod: 'EQUAL' | 'EXACT' | 'PERCENT' | 'SHARES' = 'EQUAL';
  expenseNotes = '';

  // Settle form
  settlePayerId!: number;
  settlePayeeId!: number;
  settleAmount!: number;
  settlePayerName = '';
  settlePayeeName = '';

  isSaving = false;
  errorMessage = '';

  ngOnInit() {
    this.route.paramMap.subscribe(params => {
      const id = params.get('id');
      if (id) {
        this.tripId = Number(id);
        this.loadAll();
      }
    });

    this.expenseService.getCategories().subscribe(cats => {
      this.categories = cats;
      if (cats.length > 0) this.expenseCategoryId = cats[0].id;
    });
  }

  loadAll() {
    this.isLoading = true;
    this.tripService.getTrip(this.tripId).subscribe({
      next: t => {
        this.trip = t;
        this.expensePayerId = this.authService.currentUser()?.id || t.participants[0]?.user_id;
        this.loadBalances();
        this.loadExpenses();
      },
      error: () => this.isLoading = false
    });
  }

  loadBalances() {
    this.tripService.getTripBalances(this.tripId).subscribe(b => {
      this.balances = b;
      this.isLoading = false;
    });
  }

  loadExpenses() {
    this.expenseService.getExpenses({ tripId: this.tripId }).subscribe(exp => {
      this.expenses = exp;
    });
  }

  openSettleModal(transfer: SuggestedTransfer) {
    this.settlePayerId = transfer.payer_id;
    this.settlePayeeId = transfer.payee_id;
    this.settleAmount = transfer.amount;
    this.settlePayerName = transfer.payer_name;
    this.settlePayeeName = transfer.payee_name;
    this.showSettleModal = true;
  }

  submitSettlement() {
    this.isSaving = true;
    this.settlementService.recordSettlement({
      trip_id: this.tripId,
      payer_id: this.settlePayerId,
      payee_id: this.settlePayeeId,
      amount: this.settleAmount,
      status: 'COMPLETED'
    }).subscribe({
      next: () => {
        this.isSaving = false;
        this.showSettleModal = false;
        this.loadBalances();
      },
      error: err => {
        this.isSaving = false;
        this.errorMessage = err.error?.detail || 'Failed to record settlement';
      }
    });
  }

  submitExpense() {
    if (!this.expenseTitle.trim() || !this.expenseAmount || this.expenseAmount <= 0) {
      this.errorMessage = 'Please provide title and amount';
      return;
    }

    this.isSaving = true;
    this.expenseService.createExpense({
      title: this.expenseTitle.trim(),
      amount: this.expenseAmount,
      category_id: this.expenseCategoryId || this.categories[0].id,
      payer_id: this.expensePayerId || this.authService.currentUser()?.id,
      trip_id: this.tripId,
      split_method: this.expenseSplitMethod,
      notes: this.expenseNotes || undefined
    }).subscribe({
      next: () => {
        this.isSaving = false;
        this.showAddExpenseModal = false;
        this.expenseTitle = '';
        this.expenseAmount = null;
        this.loadBalances();
        this.loadExpenses();
      },
      error: err => {
        this.isSaving = false;
        this.errorMessage = err.error?.detail || 'Failed to add trip expense';
      }
    });
  }

  getBudgetProgressPct(): number {
    if (!this.trip || !this.trip.budget || !this.balances) return 0;
    return Math.min(100, Math.round((this.balances.total_spending / this.trip.budget) * 100));
  }

  deleteExpense(id: number) {
    if (confirm('Are you sure you want to delete this trip expense?')) {
      this.expenseService.deleteExpense(id).subscribe({
        next: () => {
          this.loadBalances();
          this.loadExpenses();
        },
        error: err => {
          alert(err.error?.detail || 'Failed to delete expense');
        }
      });
    }
  }

  deleteTrip() {
    if (!this.trip) return;
    if (confirm(`Are you sure you want to delete the trip "${this.trip.name}"? This cannot be undone.`)) {
      this.tripService.deleteTrip(this.trip.id).subscribe({
        next: () => {
          this.router.navigate(['/trips']);
        },
        error: err => {
          alert(err.error?.detail || 'Failed to delete trip');
        }
      });
    }
  }
}
