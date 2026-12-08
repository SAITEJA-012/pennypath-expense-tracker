import { User } from './user.model';

export interface Settlement {
  id: number;
  group_id?: number;
  trip_id?: number;
  payer_id: number;
  payee_id: number;
  amount: number;
  currency: string;
  status: 'PENDING' | 'COMPLETED' | 'REJECTED';
  payment_method?: string;
  proof_note?: string;
  proof_image_url?: string;
  settled_at: string;
  created_at: string;
  payer?: User;
  payee?: User;
}

export interface MemberBalance {
  user_id: number;
  full_name: string;
  username: string;
  email: string;
  avatar_url?: string;
  total_paid: number;
  total_allocated: number;
  net_balance: number;
}

export interface SuggestedTransfer {
  payer_id: number;
  payer_name: string;
  payee_id: number;
  payee_name: string;
  amount: number;
}

export interface GroupBalanceSummary {
  total_spending: number;
  member_balances: MemberBalance[];
  suggested_transfers: SuggestedTransfer[];
  pending_settlements: Settlement[];
}

export interface SettlementCreatePayload {
  group_id?: number;
  trip_id?: number;
  payer_id: number;
  payee_id: number;
  amount: number;
  currency?: string;
  payment_method?: string;
  proof_note?: string;
  proof_image_url?: string;
  status?: string;
}
