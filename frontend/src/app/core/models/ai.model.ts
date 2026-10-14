export interface NaturalLanguageParseResult {
  title: string;
  amount?: number;
  currency: string;
  date?: string;
  category_id?: number;
  category_name?: string;
  merchant?: string;
  notes?: string;
  confidence: number;
}

export interface CategorizeResult {
  category_id: number;
  category_name: string;
  confidence: number;
  explanation?: string;
}

export interface SpendingInsightItem {
  title: string;
  description: string;
  type: 'WARNING' | 'TIP' | 'PRAISE' | 'INFO';
  category?: string;
}

export interface SpendingInsightsResponse {
  summary: string;
  monthly_health_score: number;
  insights: SpendingInsightItem[];
  budget_recommendations: {
    category: string;
    recommended_budget: number;
    note: string;
  }[];
}

export interface DuplicateCheckResult {
  is_duplicate: boolean;
  potential_matches: {
    id: number;
    title: string;
    amount: number;
    date: string;
    category: string;
  }[];
  reason?: string;
}
