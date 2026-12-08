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
  scope?: 'PERSONAL' | 'GROUP' | string;
  group_id?: number | null;
  group_name?: string | null;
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

export interface ReceiptItem {
  name: string;
  amount?: number;
  quantity?: number;
}

export interface ReceiptScanResult {
  merchant?: string;
  title?: string;
  amount?: number;
  currency: string;
  date?: string;
  category_id?: number;
  category_name?: string;
  tax_amount?: number;
  items: ReceiptItem[];
  confidence: number;
  raw_text?: string;
  engine_used: string;
}

