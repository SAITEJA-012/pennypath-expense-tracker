import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { DashboardSummary, ReportsResponse } from '../models/analytics.model';
import { withSwrCache } from './api-cache.util';

@Injectable({
  providedIn: 'root'
})
export class AnalyticsService {
  private readonly apiUrl = `${environment.apiUrl}/analytics`;

  constructor(private http: HttpClient) {}

  getDashboardSummary(): Observable<DashboardSummary> {
    return withSwrCache(
      'analytics:dashboard',
      this.http.get<DashboardSummary>(`${this.apiUrl}/dashboard`)
    );
  }

  getReports(filters: {
    reportScope: 'INDIVIDUAL' | 'GROUP';
    groupId?: number | null;
    startDate?: string;
    endDate?: string;
  }): Observable<ReportsResponse> {
    let params = new HttpParams().set('report_scope', filters.reportScope);
    if (filters.reportScope === 'GROUP' && filters.groupId) {
      params = params.set('group_id', filters.groupId);
    }
    if (filters.startDate) {
      params = params.set('start_date', filters.startDate);
    }
    if (filters.endDate) {
      params = params.set('end_date', filters.endDate);
    }
    const cacheKey = `analytics:reports:${params.toString()}`;
    return withSwrCache(
      cacheKey,
      this.http.get<ReportsResponse>(`${this.apiUrl}/reports`, { params }),
      60_000
    );
  }
}
