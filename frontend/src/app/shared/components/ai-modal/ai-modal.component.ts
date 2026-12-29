import { Component, EventEmitter, OnInit, Output, inject, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AiService } from '../../../core/services/ai.service';
import { ExpenseService } from '../../../core/services/expense.service';
import { GroupService } from '../../../core/services/group.service';
import { AuthService } from '../../../core/services/auth.service';
import { NaturalLanguageParseResult } from '../../../core/models/ai.model';
import { Group } from '../../../core/models/group.model';

@Component({
  selector: 'app-ai-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './ai-modal.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./ai-modal.component.css']
})
export class AiModalComponent implements OnInit {
  @Output() close = new EventEmitter<void>();
  @Output() expenseCreated = new EventEmitter<void>();

  private aiService = inject(AiService);
  private expenseService = inject(ExpenseService);
  private groupService = inject(GroupService);
  private authService = inject(AuthService);

  inputText = '';
  isAnalyzing = false;
  isSaving = false;
  parsedResult: NaturalLanguageParseResult | null = null;
  errorMessage = '';

  groups: Group[] = [];
  selectedScopeValue = 'PERSONAL';

  samples = [
    'Spent ₹450 on dinner yesterday at KFC',
    'Paid ₹500 at Biryani for group apartment',
    'Uber cab to airport ₹750 today',
    'Electricity bill ₹1,850'
  ];

  ngOnInit() {
    this.groupService.getGroups().subscribe({
      next: grps => {
        this.groups = grps || [];
      },
      error: () => {
        this.groups = [];
      }
    });
  }

  setSample(sample: string) {
    this.inputText = sample;
    this.parseText();
  }

  parseText() {
    if (!this.inputText.trim()) return;

    this.isAnalyzing = true;
    this.errorMessage = '';
    this.parsedResult = null;
    this.selectedScopeValue = 'PERSONAL';

    this.aiService.parseNaturalLanguage(this.inputText).subscribe({
      next: res => {
        this.parsedResult = res;
        this.applyParsedScope(res);
        this.isAnalyzing = false;
      },
      error: () => {
        this.errorMessage = 'Could not parse text. Please try again or enter details manually.';
        this.isAnalyzing = false;
      }
    });
  }

  private applyParsedScope(res: NaturalLanguageParseResult) {
    if (res.group_id && this.groups.some(g => g.id === res.group_id)) {
      this.selectedScopeValue = `GROUP:${res.group_id}`;
      return;
    }
    if (res.scope === 'GROUP' && this.groups.length > 0) {
      this.selectedScopeValue = `GROUP:${this.groups[0].id}`;
      return;
    }
    this.selectedScopeValue = 'PERSONAL';
  }

  getSelectedGroup(): Group | null {
    if (!this.selectedScopeValue.startsWith('GROUP:')) return null;
    const gid = Number(this.selectedScopeValue.split(':')[1]);
    return this.groups.find(g => g.id === gid) || null;
  }

  confirmAndSave() {
    if (!this.parsedResult || !this.parsedResult.amount || !this.parsedResult.category_id) {
      this.errorMessage = 'Please ensure both amount and category are recognized before saving.';
      return;
    }

    const selectedGroup = this.getSelectedGroup();
    const currentUserId = this.authService.currentUser()?.id;

    this.isSaving = true;
    this.expenseService.createExpense({
      title: this.parsedResult.title,
      amount: this.parsedResult.amount,
      currency: this.parsedResult.currency || 'INR',
      category_id: this.parsedResult.category_id,
      date: this.parsedResult.date ? new Date(this.parsedResult.date).toISOString() : new Date().toISOString(),
      merchant: this.parsedResult.merchant,
      notes: this.parsedResult.notes,
      group_id: selectedGroup ? selectedGroup.id : undefined,
      payer_id: currentUserId,
      split_method: 'EQUAL'
    }).subscribe({
      next: () => {
        this.isSaving = false;
        this.expenseCreated.emit();
        this.close.emit();
      },
      error: err => {
        this.isSaving = false;
        this.errorMessage = err.error?.detail || 'Failed to save parsed expense';
      }
    });
  }
}
