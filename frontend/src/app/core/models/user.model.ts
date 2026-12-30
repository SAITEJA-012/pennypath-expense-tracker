export interface User {
  id: number;
  email?: string | null;
  username: string;
  full_name: string;
  currency_code: string;
  is_active: boolean;
  avatar_url?: string;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface UserUpdatePayload {
  full_name?: string;
  email?: string | null;
  currency_code?: string;
  avatar_url?: string;
  password?: string;
}
