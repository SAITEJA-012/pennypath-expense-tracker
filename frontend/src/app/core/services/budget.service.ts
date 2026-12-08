import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Budget, BudgetCreatePayload } from '../models/budget.model';

@Injectable({
  providedIn: 'root'
})
export class BudgetService {
  private readonly apiUrl = `${environment.apiUrl}/budgets`;

  constructor(private http: HttpClient) {}

  getBudgets(monthYear?: string): Observable<Budget[]> {
    let params = new HttpParams();
    if (monthYear) params = params.set('month_year', monthYear);
    return this.http.get<Budget[]>(this.apiUrl, { params });
  }

  saveBudget(payload: BudgetCreatePayload): Observable<Budget> {
    return this.http.post<Budget>(this.apiUrl, payload);
  }

  deleteBudget(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.apiUrl}/${id}`);
  }
}
