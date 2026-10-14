import { Component, EventEmitter, Output, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ExpenseService } from '../../../core/services/expense.service';
import { GroupService } from '../../../core/services/group.service';
import { TripService } from '../../../core/services/trip.service';
import { AiService } from '../../../core/services/ai.service';
import { AuthService } from '../../../core/services/auth.service';
import { ExpenseCategory, ExpenseCreatePayload } from '../../../core/models/expense.model';
import { Group } from '../../../core/models/group.model';
import { Trip } from '../../../core/models/trip.model';

@Component({
  selector: 'app-quick-add-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './quick-add-modal.component.html',
  styleUrls: ['./quick-add-modal.component.css']
})
export class QuickAddModalComponent implements OnInit {
  @Output() close = new EventEmitter<void>();
  @Output() expenseCreated = new EventEmitter<void>();

  private expenseService = inject(ExpenseService);
  private groupService = inject(GroupService);
  private tripService = inject(TripService);
  private aiService = inject(AiService);
  private authService = inject(AuthService);

  categories: ExpenseCategory[] = [];
  groups: Group[] = [];
  trips: Trip[] = [];

  title = '';
  amount: number | null = null;
  categoryId: number | null = null;
  date = new Date().toISOString().substring(0, 10);
  groupId: number | null = null;
  tripId: number | null = null;
  splitMethod: 'EQUAL' | 'EXACT' | 'PERCENT' | 'SHARES' = 'EQUAL';
  merchant = '';
  notes = '';
  receiptUrl = '';
  isUploading = false;
  isSaving = false;
  errorMessage = '';

  duplicateWarning = '';

  ngOnInit() {
    this.expenseService.getCategories().subscribe(cats => {
      this.categories = cats;
      if (cats.length > 0) this.categoryId = cats[0].id;
    });

    this.groupService.getGroups().subscribe(grps => this.groups = grps);
    this.tripService.getTrips().subscribe(trps => this.trips = trps);
  }

  onTitleOrMerchantChange() {
    if (this.title.length > 2 && this.categories.length > 0) {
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

  submitExpense() {
    if (!this.title.trim()) {
      this.errorMessage = 'Please enter an expense title';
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

    this.isSaving = true;
    this.errorMessage = '';

    const payload: ExpenseCreatePayload = {
      title: this.title.trim(),
      amount: this.amount,
      category_id: this.categoryId,
      date: new Date(this.date).toISOString(),
      group_id: this.groupId ? Number(this.groupId) : undefined,
      trip_id: this.tripId ? Number(this.tripId) : undefined,
      split_method: this.splitMethod,
      merchant: this.merchant.trim() || undefined,
      notes: this.notes.trim() || undefined,
      receipt_url: this.receiptUrl || undefined
    };

    this.expenseService.createExpense(payload).subscribe({
      next: () => {
        this.isSaving = false;
        this.expenseCreated.emit();
        this.close.emit();
      },
      error: err => {
        this.isSaving = false;
        this.errorMessage = err.error?.detail || 'Failed to save expense';
      }
    });
  }
}
