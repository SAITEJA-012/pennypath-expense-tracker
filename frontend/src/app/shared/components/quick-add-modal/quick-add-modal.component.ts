import { Component, EventEmitter, Input, Output, inject, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ExpenseService } from '../../../core/services/expense.service';
import { GroupService } from '../../../core/services/group.service';
import { AiService } from '../../../core/services/ai.service';
import { AuthService } from '../../../core/services/auth.service';
import { DateInputComponent } from '../date-input/date-input.component';
import { ExpenseCategory, ExpenseCreatePayload, ExpenseSplitInput } from '../../../core/models/expense.model';
import { Group } from '../../../core/models/group.model';

@Component({
  selector: 'app-quick-add-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, DateInputComponent],
  templateUrl: './quick-add-modal.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./quick-add-modal.component.css']
})
export class QuickAddModalComponent implements OnInit {
  @Input() initialType: 'IN' | 'OUT' = 'OUT';
  @Input() initialDate?: string;
  @Output() close = new EventEmitter<void>();
  @Output() expenseCreated = new EventEmitter<void>();

  private expenseService = inject(ExpenseService);
  private groupService = inject(GroupService);
  private aiService = inject(AiService);
  authService = inject(AuthService);

  transactionType: 'IN' | 'OUT' = 'OUT';

  categories: ExpenseCategory[] = [];
  groups: Group[] = [];

  title = '';
  amount: number | null = null;
  categoryId: number | null = null;
  date = new Date().toISOString().substring(0, 10);
  groupId: number | null = null;
  payerId: number | null = null;
  splitMethod: 'EQUAL' | 'EXACT' | 'PERCENT' | 'SHARES' = 'EQUAL';
  selectedSplitMemberIds: number[] = [];
  customSplitValues: { [userId: number]: number } = {};
  merchant = '';
  notes = '';
  receiptUrl = '';
  isUploading = false;
  isSaving = false;
  errorMessage = '';

  duplicateWarning = '';
  showNewCategoryForm = false;
  newCategoryName = '';
  newCategoryColor = '#10b981';
  readonly categoryColorOptions = [
    '#10b981', '#0284c7', '#6366f1', '#f97316',
    '#ec4899', '#eab308', '#8b5cf6', '#ef4444'
  ];
  isCreatingCategory = false;

  ngOnInit() {
    this.transactionType = this.initialType || 'OUT';
    if (this.initialDate) {
      this.date = this.initialDate;
    }

    this.loadScopedCategories();
    this.groupService.getGroups().subscribe(grps => this.groups = grps);
  }

  private loadScopedCategories(selectId?: number, retried: boolean = false) {
    this.expenseService.getCategories(this.groupId).subscribe({
      next: cats => {
        this.categories = cats;
        if (selectId) {
          this.categoryId = selectId;
        } else if (!this.categoryId || !cats.some(c => c.id === this.categoryId)) {
          this.updateDefaultCategory();
        }
      },
      error: () => {
        if (!retried) {
          setTimeout(() => this.loadScopedCategories(selectId, true), 800);
        }
      }
    });
  }

  toggleNewCategoryForm() {
    this.showNewCategoryForm = !this.showNewCategoryForm;
    this.newCategoryName = '';
    this.newCategoryColor = '#10b981';
    this.errorMessage = '';
  }

  saveNewCategory() {
    const name = this.newCategoryName.trim();
    if (!name) {
      this.errorMessage = 'Please enter a category name';
      return;
    }
    this.isCreatingCategory = true;
    this.errorMessage = '';
    this.expenseService.createCategory({
      name,
      icon: 'receipt',
      color: this.newCategoryColor,
      group_id: this.groupId || null
    }).subscribe({
      next: created => {
        this.isCreatingCategory = false;
        this.showNewCategoryForm = false;
        this.newCategoryName = '';
        this.loadScopedCategories(created.id);
      },
      error: err => {
        this.isCreatingCategory = false;
        this.errorMessage = err.error?.detail || 'Failed to create category';
      }
    });
  }

  setTransactionType(type: 'IN' | 'OUT') {
    this.transactionType = type;
    this.updateDefaultCategory();
  }

  private updateDefaultCategory() {
    if (this.categories.length === 0) return;

    if (this.transactionType === 'IN') {
      const inc = this.categories.find(c =>
        c.name.toLowerCase().includes('income') ||
        c.name.toLowerCase().includes('salary') ||
        c.name.toLowerCase().includes('freelance') ||
        c.name.toLowerCase().includes('investment')
      );
      if (inc) this.categoryId = inc.id;
    } else {
      const exp = this.categories.find(c =>
        !c.name.toLowerCase().includes('income') &&
        !c.name.toLowerCase().includes('salary')
      );
      if (exp) this.categoryId = exp.id;
    }
  }

  onTitleOrMerchantChange() {
    if (this.title.length > 2 && this.categories.length > 0 && this.transactionType === 'OUT') {
      this.aiService.categorize(this.title, this.merchant).subscribe(res => {
        if (res && res.confidence > 0.7) {
          this.categoryId = res.category_id;
        }
      });
    }

    if (this.amount && this.amount > 0 && this.title.length > 2) {
      this.aiService.checkDuplicate(this.title, this.amount, this.date, this.merchant).subscribe(res => {
        if (res.is_duplicate) {
          this.duplicateWarning = res.reason || 'Potential duplicate expense detected';
        } else {
          this.duplicateWarning = '';
        }
      });
    }
  }

  onFileSelected(event: any) {
    const file: File = event.target.files[0];
    if (file) {
      this.isUploading = true;
      this.expenseService.uploadReceipt(file).subscribe({
        next: res => {
          this.receiptUrl = res.receipt_url;
          this.isUploading = false;
        },
        error: () => {
          this.errorMessage = 'Failed to upload receipt image';
          this.isUploading = false;
        }
      });
    }
  }

  get selectedGroup(): Group | undefined {
    if (!this.groupId) return undefined;
    return this.groups.find(g => g.id === Number(this.groupId));
  }

  onGroupChange() {
    const grp = this.selectedGroup;
    if (grp) {
      this.payerId = this.authService.currentUser()?.id || grp.members[0]?.user_id || null;
      this.selectedSplitMemberIds = grp.members.map(m => m.user_id);
      this.syncCustomValues();
    } else {
      this.selectedSplitMemberIds = [];
      this.customSplitValues = {};
    }
    this.loadScopedCategories();
  }

  setSplitMethod(method: 'EQUAL' | 'EXACT' | 'PERCENT' | 'SHARES') {
    this.splitMethod = method;
    this.syncCustomValues();
  }

  isMemberSelected(userId: number): boolean {
    return this.selectedSplitMemberIds.includes(userId);
  }

  toggleSplitMember(userId: number) {
    if (this.isMemberSelected(userId)) {
      if (this.selectedSplitMemberIds.length > 1) {
        this.selectedSplitMemberIds = this.selectedSplitMemberIds.filter(id => id !== userId);
      }
    } else {
      this.selectedSplitMemberIds = [...this.selectedSplitMemberIds, userId];
    }
    this.syncCustomValues();
  }

  selectAllGroupMembers() {
    if (!this.selectedGroup) return;
    this.selectedSplitMemberIds = this.selectedGroup.members.map(m => m.user_id);
    this.syncCustomValues();
  }

  selectOnlyMeMember() {
    const myId = this.authService.currentUser()?.id || this.payerId;
    if (myId) {
      this.selectedSplitMemberIds = [myId];
      this.syncCustomValues();
    }
  }

  syncCustomValues() {
    const n = this.selectedSplitMemberIds.length || 1;
    const total = Number(this.amount || 0);
    if (this.splitMethod === 'EXACT') {
      const equalAmt = total > 0 ? Math.round((total / n) * 100) / 100 : 0;
      for (const uid of this.selectedSplitMemberIds) {
        if (this.customSplitValues[uid] === undefined) this.customSplitValues[uid] = equalAmt;
      }
    } else if (this.splitMethod === 'PERCENT') {
      const equalPct = Math.round((100 / n) * 100) / 100;
      for (const uid of this.selectedSplitMemberIds) {
        this.customSplitValues[uid] = equalPct;
      }
    } else if (this.splitMethod === 'SHARES') {
      for (const uid of this.selectedSplitMemberIds) {
        if (!this.customSplitValues[uid] || this.customSplitValues[uid] <= 0) this.customSplitValues[uid] = 1;
      }
    }
  }

  get perPersonPreview(): number {
    const total = Number(this.amount || 0);
    const n = this.selectedSplitMemberIds.length || 1;
    return total > 0 ? total / n : 0;
  }

  get customSplitSum(): number {
    return this.selectedSplitMemberIds.reduce((sum, uid) => sum + Number(this.customSplitValues[uid] || 0), 0);
  }

  submitExpense() {
    if (!this.title.trim()) {
      this.errorMessage = 'Please enter a title';
      return;
    }
    if (!this.amount || this.amount <= 0) {
      this.errorMessage = 'Please enter a valid amount greater than 0';
      return;
    }
    if (!this.categoryId) {
      this.errorMessage = 'Please select a category';
      return;
    }

    let splitsPayload: ExpenseSplitInput[] | undefined = undefined;
    if (this.groupId && this.transactionType === 'OUT') {
      if (this.selectedSplitMemberIds.length === 0) {
        this.errorMessage = 'Please select at least one member to split with';
        return;
      }
      splitsPayload = this.selectedSplitMemberIds.map(uid => ({
        user_id: uid,
        split_value: this.splitMethod === 'EQUAL' ? 1 : Number(this.customSplitValues[uid] || 0)
      }));
      if (this.splitMethod === 'EXACT' && Math.abs(this.customSplitSum - Number(this.amount)) > 0.02) {
        this.errorMessage = `Exact split total (₹${this.customSplitSum.toFixed(2)}) must equal ₹${Number(this.amount).toFixed(2)}`;
        return;
      }
      if (this.splitMethod === 'PERCENT' && Math.abs(this.customSplitSum - 100) > 0.1) {
        this.errorMessage = `Percentages must sum to 100% (currently ${this.customSplitSum.toFixed(1)}%)`;
        return;
      }
    }

    this.isSaving = true;
    this.errorMessage = '';

    let dateIso = new Date().toISOString();
    if (this.date) {
      const parts = this.date.split('-');
      if (parts.length === 3) {
        const y = Number(parts[0]);
        const m = Number(parts[1]);
        const d = Number(parts[2]);
        dateIso = new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).toISOString();
      }
    }

    const payload: ExpenseCreatePayload = {
      title: this.title.trim(),
      amount: Number(this.amount),
      category_id: Number(this.categoryId),
      date: dateIso,
      payer_id: this.groupId && this.payerId ? Number(this.payerId) : undefined,
      group_id: this.groupId ? Number(this.groupId) : undefined,
      split_method: this.splitMethod,
      merchant: this.merchant.trim() || undefined,
      notes: this.notes.trim() || undefined,
      receipt_url: this.receiptUrl || undefined,
      splits: splitsPayload
    };

    this.expenseService.createExpense(payload).subscribe({
      next: () => {
        this.isSaving = false;
        this.expenseCreated.emit();
        this.close.emit();
      },
      error: err => {
        this.isSaving = false;
        this.errorMessage = err.error?.detail || 'Failed to save entry';
      }
    });
  }
}
