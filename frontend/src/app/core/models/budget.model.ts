import { ExpenseCategory } from './expense.model';

export interface Budget {
  id: number;
  user_id: number;
  category_id?: number;
  month_year: string;
  amount_limit: number;
  alert_threshold: number;
  created_at: string;
  updated_at: string;
  category?: ExpenseCategory;
  spent_amount: number;
  remaining_amount: number;
  spent_percentage: number;
}

export interface BudgetCreatePayload {
  category_id?: number | null;
  month_year: string;
  amount_limit: number;
  alert_threshold?: number;
}
