import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  NaturalLanguageParseResult,
  CategorizeResult,
  SpendingInsightsResponse,
  DuplicateCheckResult,
  ReceiptScanResult
} from '../models/ai.model';
import { withSwrCache } from './api-cache.util';

@Injectable({
  providedIn: 'root'
})
export class AiService {
  private readonly apiUrl = `${environment.apiUrl}/ai`;

  constructor(private http: HttpClient) {}

  parseNaturalLanguage(text: string): Observable<NaturalLanguageParseResult> {
    return this.http.post<NaturalLanguageParseResult>(`${this.apiUrl}/parse`, { text });
  }

  categorize(title: string, merchant?: string, amount?: number): Observable<CategorizeResult> {
    return this.http.post<CategorizeResult>(`${this.apiUrl}/categorize`, { title, merchant, amount });
  }

  getInsights(): Observable<SpendingInsightsResponse> {
    return withSwrCache(
      'ai:insights',
      this.http.get<SpendingInsightsResponse>(`${this.apiUrl}/insights`)
    );
  }

  checkDuplicate(title: string, amount: number, date: string, merchant?: string): Observable<DuplicateCheckResult> {
    return this.http.post<DuplicateCheckResult>(`${this.apiUrl}/check-duplicate`, { title, amount, date, merchant });
  }

  parseReceiptText(text: string): Observable<ReceiptScanResult> {
    return this.http.post<ReceiptScanResult>(`${this.apiUrl}/parse-receipt-text`, { text });
  }

  scanReceiptImage(file: File): Observable<ReceiptScanResult> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<ReceiptScanResult>(`${this.apiUrl}/scan-receipt`, formData);
  }
}

