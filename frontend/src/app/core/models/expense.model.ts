import { User } from './user.model';

export interface ExpenseCategory {
  id: number;
  name: string;
  icon: string;
  color: string;
  is_default: boolean;
  created_by_id?: number;
  group_id?: number | null;
}

export interface ExpenseSplit {
  id?: number;
  user_id: number;
  allocated_amount: number;
  split_value: number;
  is_settled?: boolean;
  user?: User;
}

export interface ExpenseSplitInput {
  user_id: number;
  split_value?: number;
  allocated_amount?: number;
}

export interface Expense {
  id: number;
  title: string;
  amount: number;
  currency: string;
  date: string;
  category_id: number;
  payer_id: number;
  creator_id: number;
  group_id?: number;
  trip_id?: number;
  split_method: 'EQUAL' | 'EXACT' | 'PERCENT' | 'SHARES';
  merchant?: string;
  notes?: string;
  receipt_url?: string;
  created_at: string;
  category?: ExpenseCategory;
  payer?: User;
  creator?: User;
  splits: ExpenseSplit[];
}

export interface ExpenseCreatePayload {
  title: string;
  amount: number;
  currency?: string;
  date?: string;
  category_id: number;
  payer_id?: number;
  group_id?: number;
  trip_id?: number;
  split_method?: 'EQUAL' | 'EXACT' | 'PERCENT' | 'SHARES';
  merchant?: string;
  notes?: string;
  receipt_url?: string;
  splits?: ExpenseSplitInput[];
}
