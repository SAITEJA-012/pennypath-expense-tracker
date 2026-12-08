import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Group, GroupCreatePayload, ActivityLogItem } from '../models/group.model';
import { GroupBalanceSummary } from '../models/settlement.model';

@Injectable({
  providedIn: 'root'
})
export class GroupService {
  private readonly apiUrl = `${environment.apiUrl}/groups`;

  constructor(private http: HttpClient) {}

  getGroups(): Observable<Group[]> {
    return this.http.get<Group[]>(this.apiUrl);
  }

  getGroup(id: number): Observable<Group> {
    return this.http.get<Group>(`${this.apiUrl}/${id}`);
  }

  createGroup(payload: GroupCreatePayload): Observable<Group> {
    return this.http.post<Group>(this.apiUrl, payload);
  }

  updateGroup(id: number, payload: Partial<GroupCreatePayload>): Observable<Group> {
    return this.http.put<Group>(`${this.apiUrl}/${id}`, payload);
  }

  deleteGroup(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.apiUrl}/${id}`);
  }

  joinGroupByCode(inviteCode: string): Observable<Group> {
    return this.http.post<Group>(`${this.apiUrl}/join`, { invite_code: inviteCode });
  }

  addMember(groupId: number, userId: number, role: string = 'member'): Observable<any> {
    return this.http.post(`${this.apiUrl}/${groupId}/members/${userId}?role=${role}`, {});
  }

  removeMember(groupId: number, userId: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.apiUrl}/${groupId}/members/${userId}`);
  }

  getGroupBalances(groupId: number): Observable<GroupBalanceSummary> {
    return this.http.get<GroupBalanceSummary>(`${this.apiUrl}/${groupId}/balances`);
  }

  getGroupActivity(groupId: number): Observable<ActivityLogItem[]> {
    return this.http.get<ActivityLogItem[]>(`${this.apiUrl}/${groupId}/activity`);
  }
}
