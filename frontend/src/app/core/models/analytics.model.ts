import { Expense } from './expense.model';

export interface CategorySpend {
  category_id: number;
  category_name: string;
  icon: string;
  color: string;
  amount: number;
  percentage: number;
}

export interface MonthlyTrend {
  month: string;
  personal_amount: number;
  group_amount: number;
  total_amount: number;
}

export interface DashboardSummary {
  total_personal_spending_this_month: number;
  previous_month_spending: number;
  month_over_month_change_pct: number;
  remaining_monthly_budget?: number;
  monthly_budget_limit?: number;
  largest_category?: string;
  total_owed_to_others: number;
  total_owed_by_others: number;
  recent_expenses: Expense[];
  category_breakdown: CategorySpend[];
  spending_trend: MonthlyTrend[];
}
