import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Group, GroupCreatePayload, ActivityLogItem } from '../models/group.model';
import { GroupBalanceSummary } from '../models/settlement.model';
import { invalidateCache, withSwrCache } from './api-cache.util';

@Injectable({
  providedIn: 'root'
})
export class GroupService {
  private readonly apiUrl = `${environment.apiUrl}/groups`;

  constructor(private http: HttpClient) {}

  getGroups(): Observable<Group[]> {
    return withSwrCache('groups:list', this.http.get<Group[]>(this.apiUrl), 60_000);
  }

  getGroup(id: number): Observable<Group> {
    return withSwrCache(`groups:detail:${id}`, this.http.get<Group>(`${this.apiUrl}/${id}`), 60_000);
  }

  createGroup(payload: GroupCreatePayload): Observable<Group> {
    return this.http.post<Group>(this.apiUrl, payload).pipe(
      tap(() => invalidateCache('groups:', 'analytics:'))
    );
  }

  updateGroup(id: number, payload: Partial<GroupCreatePayload>): Observable<Group> {
    return this.http.put<Group>(`${this.apiUrl}/${id}`, payload).pipe(
      tap(() => invalidateCache('groups:'))
    );
  }

  deleteGroup(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.apiUrl}/${id}`).pipe(
      tap(() => invalidateCache('groups:', 'analytics:', 'expenses:'))
    );
  }

  joinGroupByCode(inviteCode: string): Observable<Group> {
    return this.http.post<Group>(`${this.apiUrl}/join`, { invite_code: inviteCode }).pipe(
      tap(() => invalidateCache('groups:', 'analytics:'))
    );
  }

  addMember(groupId: number, userId: number, role: string = 'member'): Observable<any> {
    return this.http.post(`${this.apiUrl}/${groupId}/members/${userId}?role=${role}`, {}).pipe(
      tap(() => invalidateCache('groups:'))
    );
  }

  removeMember(groupId: number, userId: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.apiUrl}/${groupId}/members/${userId}`).pipe(
      tap(() => invalidateCache('groups:'))
    );
  }

  getGroupBalances(groupId: number): Observable<GroupBalanceSummary> {
    return withSwrCache(
      `groups:balances:${groupId}`,
      this.http.get<GroupBalanceSummary>(`${this.apiUrl}/${groupId}/balances`),
      30_000
    );
  }

  getGroupActivity(groupId: number): Observable<ActivityLogItem[]> {
    return this.http.get<ActivityLogItem[]>(`${this.apiUrl}/${groupId}/activity`);
  }
}
