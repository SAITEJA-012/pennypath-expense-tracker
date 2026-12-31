import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Expense, ExpenseCategory, ExpenseCreatePayload } from '../models/expense.model';
import { invalidateCache, withSwrCache } from './api-cache.util';

@Injectable({
  providedIn: 'root'
})
export class ExpenseService {
  private readonly apiUrl = `${environment.apiUrl}/expenses`;

  constructor(private http: HttpClient) {}

  getCategories(groupId?: number | null): Observable<ExpenseCategory[]> {
    let params = new HttpParams();
    if (groupId) params = params.set('group_id', groupId);
    const scopeKey = groupId ? `group:${groupId}` : 'personal';
    return withSwrCache(
      `expenses:categories:${scopeKey}`,
      this.http.get<ExpenseCategory[]>(`${this.apiUrl}/categories`, { params }),
      300_000
    );
  }

  createCategory(payload: { name: string; icon?: string; color?: string; group_id?: number | null }): Observable<ExpenseCategory> {
    return this.http.post<ExpenseCategory>(`${this.apiUrl}/categories`, payload).pipe(
      tap(() => invalidateCache('expenses:', 'analytics:', 'ai:'))
    );
  }

  getExpenses(filters?: {
    groupId?: number;
    tripId?: number;
    categoryId?: number;
    startDate?: string;
    endDate?: string;
    search?: string;
    personalOnly?: boolean;
    skip?: number;
    limit?: number;
  }): Observable<Expense[]> {
    let params = new HttpParams();
    if (filters?.groupId) params = params.set('group_id', filters.groupId);
    if (filters?.tripId) params = params.set('trip_id', filters.tripId);
    if (filters?.categoryId) params = params.set('category_id', filters.categoryId);
    if (filters?.startDate) params = params.set('start_date', filters.startDate);
    if (filters?.endDate) params = params.set('end_date', filters.endDate);
    if (filters?.search) params = params.set('search', filters.search);
    if (filters?.personalOnly) params = params.set('personal_only', true);
    if (filters?.skip !== undefined) params = params.set('skip', filters.skip);
    if (filters?.limit !== undefined) params = params.set('limit', filters.limit);

    const cacheKey = `expenses:list:${params.toString()}`;
    return withSwrCache(cacheKey, this.http.get<Expense[]>(this.apiUrl, { params }), 60_000);
  }

  getExpense(id: number): Observable<Expense> {
    return this.http.get<Expense>(`${this.apiUrl}/${id}`);
  }

  createExpense(payload: ExpenseCreatePayload): Observable<Expense> {
    return this.http.post<Expense>(this.apiUrl, payload).pipe(
      tap(() => invalidateCache('expenses:', 'analytics:', 'ai:', 'budgets:', 'groups:'))
    );
  }

  updateExpense(id: number, payload: Partial<ExpenseCreatePayload>): Observable<Expense> {
    return this.http.put<Expense>(`${this.apiUrl}/${id}`, payload).pipe(
      tap(() => invalidateCache('expenses:', 'analytics:', 'ai:', 'budgets:', 'groups:'))
    );
  }

  deleteExpense(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.apiUrl}/${id}`).pipe(
      tap(() => invalidateCache('expenses:', 'analytics:', 'ai:', 'budgets:', 'groups:'))
    );
  }

  uploadReceipt(file: File): Observable<{ receipt_url: string; filename: string }> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<{ receipt_url: string; filename: string }>(`${this.apiUrl}/upload-receipt`, formData);
  }

  exportCsvUrl(groupId?: number, tripId?: number): string {
    let url = `${this.apiUrl}/export/csv`;
    if (groupId) url += `?group_id=${groupId}`;
    else if (tripId) url += `?trip_id=${tripId}`;
    return url;
  }
}
