import { Component, EventEmitter, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AiService } from '../../../core/services/ai.service';
import { ExpenseService } from '../../../core/services/expense.service';
import { NaturalLanguageParseResult } from '../../../core/models/ai.model';

@Component({
  selector: 'app-ai-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './ai-modal.component.html',
  styleUrls: ['./ai-modal.component.css']
})
export class AiModalComponent {
  @Output() close = new EventEmitter<void>();
  @Output() expenseCreated = new EventEmitter<void>();

  private aiService = inject(AiService);
  private expenseService = inject(ExpenseService);

  inputText = '';
  isAnalyzing = false;
  isSaving = false;
  parsedResult: NaturalLanguageParseResult | null = null;
  errorMessage = '';

  samples = [
    'Spent ₹450 on dinner yesterday at KFC',
    'Uber cab to airport ₹750 today',
    'Groceries at Walmart ₹1,200',
    'Electricity bill ₹1,850'
  ];

  setSample(sample: string) {
    this.inputText = sample;
    this.parseText();
  }

  parseText() {
    if (!this.inputText.trim()) return;

    this.isAnalyzing = true;
    this.errorMessage = '';
    this.parsedResult = null;

    this.aiService.parseNaturalLanguage(this.inputText).subscribe({
      next: res => {
        this.parsedResult = res;
        this.isAnalyzing = false;
      },
      error: () => {
        this.errorMessage = 'Could not parse text. Please try again or enter details manually.';
        this.isAnalyzing = false;
      }
    });
  }

  confirmAndSave() {
    if (!this.parsedResult || !this.parsedResult.amount || !this.parsedResult.category_id) {
      this.errorMessage = 'Please ensure both amount and category are recognized before saving.';
      return;
    }

    this.isSaving = true;
    this.expenseService.createExpense({
      title: this.parsedResult.title,
      amount: this.parsedResult.amount,
      currency: this.parsedResult.currency || 'INR',
      category_id: this.parsedResult.category_id,
      date: this.parsedResult.date ? new Date(this.parsedResult.date).toISOString() : new Date().toISOString(),
      merchant: this.parsedResult.merchant,
      notes: this.parsedResult.notes,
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
