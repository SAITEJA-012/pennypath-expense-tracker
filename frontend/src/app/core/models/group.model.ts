import { User } from './user.model';

export interface GroupMember {
  id: number;
  group_id: number;
  user_id: number;
  role: string;
  joined_at: string;
  user: User;
}

export interface Group {
  id: number;
  name: string;
  description?: string;
  avatar_url?: string;
  created_by_id?: number;
  invite_code: string;
  created_at: string;
  updated_at: string;
  creator?: User;
  members: GroupMember[];
}

export interface GroupCreatePayload {
  name: string;
  description?: string;
  avatar_url?: string;
}

export interface ActivityLogItem {
  id: number;
  action: string;
  details: string;
  created_at: string;
  user_name: string;
}
