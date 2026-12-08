import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Trip, TripCreatePayload } from '../models/trip.model';
import { GroupBalanceSummary } from '../models/settlement.model';

@Injectable({
  providedIn: 'root'
})
export class TripService {
  private readonly apiUrl = `${environment.apiUrl}/trips`;

  constructor(private http: HttpClient) {}

  getTrips(): Observable<Trip[]> {
    return this.http.get<Trip[]>(this.apiUrl);
  }

  getTrip(id: number): Observable<Trip> {
    return this.http.get<Trip>(`${this.apiUrl}/${id}`);
  }

  createTrip(payload: TripCreatePayload): Observable<Trip> {
    return this.http.post<Trip>(this.apiUrl, payload);
  }

  updateTrip(id: number, payload: Partial<TripCreatePayload>): Observable<Trip> {
    return this.http.put<Trip>(`${this.apiUrl}/${id}`, payload);
  }

  deleteTrip(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.apiUrl}/${id}`);
  }

  addParticipant(tripId: number, userId: number): Observable<any> {
    return this.http.post(`${this.apiUrl}/${tripId}/participants/${userId}`, {});
  }

  getTripBalances(tripId: number): Observable<GroupBalanceSummary> {
    return this.http.get<GroupBalanceSummary>(`${this.apiUrl}/${tripId}/balances`);
  }
}
