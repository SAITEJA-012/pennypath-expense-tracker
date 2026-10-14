import { User } from './user.model';

export interface TripParticipant {
  id: number;
  trip_id: number;
  user_id: number;
  joined_at: string;
  user: User;
}

export interface Trip {
  id: number;
  group_id?: number;
  name: string;
  destination?: string;
  start_date?: string;
  end_date?: string;
  budget: number;
  currency: string;
  created_by_id?: number;
  created_at: string;
  creator?: User;
  participants: TripParticipant[];
}

export interface TripCreatePayload {
  name: string;
  destination?: string;
  start_date?: string;
  end_date?: string;
  budget?: number;
  currency?: string;
  group_id?: number;
  participant_ids?: number[];
}
