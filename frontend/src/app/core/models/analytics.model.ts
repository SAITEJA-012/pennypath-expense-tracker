import { Expense } from './expense.model';

export interface CategorySpend {
  category_id: number;
  category_name: string;
  icon: string;
  color: string;
  amount: number;
  percentage: number;
  count?: number;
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

export interface ReportMemberSpend {
  user_id: number;
  full_name: string;
  username: string;
  total_paid: number;
  fair_share: number;
  net_balance: number;
}

export interface ReportTransactionItem {
  id: number;
  title: string;
  date: string;
  category_name: string;
  category_color: string;
  scope: string;
  group_name?: string;
  payer_name: string;
  total_bill_amount: number;
  effective_amount: number;
  split_method: string;
}

export interface ReportsResponse {
  report_scope: 'INDIVIDUAL' | 'GROUP';
  group_id?: number;
  group_name?: string;
  start_date?: string;
  end_date?: string;
  total_spend: number;
  personal_spend: number;
  shared_split_spend: number;
  transaction_count: number;
  largest_category?: string;
  category_breakdown: CategorySpend[];
  trend: MonthlyTrend[];
  member_breakdown: ReportMemberSpend[];
  transactions: ReportTransactionItem[];
}
