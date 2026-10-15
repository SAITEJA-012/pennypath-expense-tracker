import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { GroupService } from '../../../core/services/group.service';
import { ExpenseService } from '../../../core/services/expense.service';
import { SettlementService } from '../../../core/services/settlement.service';
import { AuthService } from '../../../core/services/auth.service';
import { Group, ActivityLogItem } from '../../../core/models/group.model';
import { Expense, ExpenseCategory } from '../../../core/models/expense.model';
import { GroupBalanceSummary, SuggestedTransfer } from '../../../core/models/settlement.model';

@Component({
  selector: 'app-group-detail',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './group-detail.component.html',
  styleUrls: ['./group-detail.component.css']
})
export class GroupDetailComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private groupService = inject(GroupService);
  private expenseService = inject(ExpenseService);
  private settlementService = inject(SettlementService);
  authService = inject(AuthService);

  groupId!: number;
  group: Group | null = null;
  balances: GroupBalanceSummary | null = null;
  expenses: Expense[] = [];
  activities: ActivityLogItem[] = [];
  categories: ExpenseCategory[] = [];

  activeTab: 'BALANCES' | 'EXPENSES' | 'MEMBERS' | 'ACTIVITY' = 'BALANCES';
  isLoading = true;

  // Modals
  showAddExpenseModal = false;
  showSettleModal = false;
  showAddMemberModal = false;

  // Add Expense form in group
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
  settleMethod = 'UPI / Cash / Transfer';
  settleProof = '';

  // Add Member
  addUserId: number | null = null;

  isSaving = false;
  errorMessage = '';
  copySuccess = false;

  ngOnInit() {
    this.route.paramMap.subscribe(params => {
      const id = params.get('id');
      if (id) {
        this.groupId = Number(id);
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
    this.groupService.getGroup(this.groupId).subscribe({
      next: g => {
        this.group = g;
        this.expensePayerId = this.authService.currentUser()?.id || g.members[0]?.user_id;
        this.loadBalances();
        this.loadExpenses();
        this.loadActivity();
      },
      error: () => this.isLoading = false
    });
  }

  loadBalances() {
    this.groupService.getGroupBalances(this.groupId).subscribe(b => {
      this.balances = b;
      this.isLoading = false;
    });
  }

  loadExpenses() {
    this.expenseService.getExpenses({ groupId: this.groupId }).subscribe(exp => {
      this.expenses = exp;
    });
  }

  loadActivity() {
    this.groupService.getGroupActivity(this.groupId).subscribe(act => {
      this.activities = act;
    });
  }

  copyInviteCode() {
    if (this.group?.invite_code) {
      navigator.clipboard.writeText(this.group.invite_code);
      this.copySuccess = true;
      setTimeout(() => this.copySuccess = false, 2000);
    }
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
      group_id: this.groupId,
      payer_id: this.settlePayerId,
      payee_id: this.settlePayeeId,
      amount: this.settleAmount,
      payment_method: this.settleMethod,
      proof_note: this.settleProof || undefined,
      status: 'COMPLETED'
    }).subscribe({
      next: () => {
        this.isSaving = false;
        this.showSettleModal = false;
        this.loadBalances();
        this.loadActivity();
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
      group_id: this.groupId,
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
        this.loadActivity();
      },
      error: err => {
        this.isSaving = false;
        this.errorMessage = err.error?.detail || 'Failed to add shared expense';
      }
    });
  }

  addMember() {
    if (!this.addUserId) return;
    this.isSaving = true;
    this.groupService.addMember(this.groupId, this.addUserId).subscribe({
      next: () => {
        this.isSaving = false;
        this.showAddMemberModal = false;
        this.addUserId = null;
        this.loadAll();
      },
      error: err => {
        this.isSaving = false;
        this.errorMessage = err.error?.detail || 'Failed to add member';
      }
    });
  }

  deleteExpense(id: number) {
    if (confirm('Delete this expense from the group?')) {
      this.expenseService.deleteExpense(id).subscribe(() => {
        this.loadBalances();
        this.loadExpenses();
        this.loadActivity();
      });
    }
  }

  get isAdmin(): boolean {
    if (!this.group || !this.authService.currentUser()) return false;
    const currentUserId = this.authService.currentUser()!.id;
    if (this.group.created_by_id === currentUserId) return true;
    const member = this.group.members.find(m => m.user_id === currentUserId);
    return member?.role === 'admin';
  }

  deleteGroup() {
    if (!this.group) return;
    if (confirm(`Are you sure you want to delete "${this.group.name}"? This action cannot be undone and will delete all group expenses and records.`)) {
      this.isSaving = true;
      this.groupService.deleteGroup(this.groupId).subscribe({
        next: () => {
          this.isSaving = false;
          this.router.navigate(['/groups']);
        },
        error: err => {
          this.isSaving = false;
          alert(err.error?.detail || 'Failed to delete group');
        }
      });
    }
  }

  removeMember(memberUserId: number, memberName: string) {
    if (confirm(`Are you sure you want to remove ${memberName} from this group?`)) {
      this.groupService.removeMember(this.groupId, memberUserId).subscribe({
        next: () => {
          this.loadAll();
        },
        error: err => {
          alert(err.error?.detail || 'Failed to remove member');
        }
      });
    }
  }
}
