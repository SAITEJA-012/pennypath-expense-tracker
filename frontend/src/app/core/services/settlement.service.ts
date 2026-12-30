import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Settlement, SettlementCreatePayload } from '../models/settlement.model';
import { invalidateCache, withSwrCache } from './api-cache.util';

@Injectable({
  providedIn: 'root'
})
export class SettlementService {
  private readonly apiUrl = `${environment.apiUrl}/settlements`;

  constructor(private http: HttpClient) {}

  recordSettlement(payload: SettlementCreatePayload): Observable<Settlement> {
    return this.http.post<Settlement>(this.apiUrl, payload).pipe(
      tap(() => invalidateCache('settlements:', 'groups:', 'analytics:'))
    );
  }

  uploadProof(file: File): Observable<{ proof_image_url: string; filename: string }> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<{ proof_image_url: string; filename: string }>(`${this.apiUrl}/upload-proof`, formData);
  }

  updateStatus(id: number, status: 'COMPLETED' | 'PENDING' | 'REJECTED'): Observable<Settlement> {
    return this.http.patch<Settlement>(`${this.apiUrl}/${id}/status?new_status=${status}`, {}).pipe(
      tap(() => invalidateCache('settlements:', 'groups:', 'analytics:'))
    );
  }

  getHistory(groupId?: number, tripId?: number): Observable<Settlement[]> {
    let params = new HttpParams();
    if (groupId) params = params.set('group_id', groupId);
    if (tripId) params = params.set('trip_id', tripId);
    return withSwrCache(
      `settlements:history:${params.toString()}`,
      this.http.get<Settlement[]>(`${this.apiUrl}/history`, { params }),
      30_000
    );
  }
}
