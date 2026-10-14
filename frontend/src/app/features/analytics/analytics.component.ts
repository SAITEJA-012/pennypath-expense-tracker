import { Component, OnInit, ViewChild, ElementRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Chart } from 'chart.js/auto';
import { AnalyticsService } from '../../core/services/analytics.service';
import { ExpenseService } from '../../core/services/expense.service';
import { AiService } from '../../core/services/ai.service';
import { DashboardSummary } from '../../core/models/analytics.model';
import { SpendingInsightsResponse } from '../../core/models/ai.model';

@Component({
  selector: 'app-analytics',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './analytics.component.html',
  styleUrls: ['./analytics.component.css']
})
export class AnalyticsComponent implements OnInit {
  analyticsService = inject(AnalyticsService);
  expenseService = inject(ExpenseService);
  aiService = inject(AiService);

  @ViewChild('pieChart') pieChartRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('barChart') barChartRef!: ElementRef<HTMLCanvasElement>;

  summary: DashboardSummary | null = null;
  insights: SpendingInsightsResponse | null = null;
  isLoading = true;

  private pieInstance: any;
  private barInstance: any;

  ngOnInit() {
    this.analyticsService.getDashboardSummary().subscribe({
      next: data => {
        this.summary = data;
        this.isLoading = false;
        setTimeout(() => this.renderCharts(), 50);
      },
      error: () => this.isLoading = false
    });

    this.aiService.getInsights().subscribe(ins => this.insights = ins);
  }

  renderCharts() {
    if (!this.summary) return;

    if (this.pieChartRef && this.summary.category_breakdown.length > 0) {
      if (this.pieInstance) this.pieInstance.destroy();
      const ctx = this.pieChartRef.nativeElement.getContext('2d');
      if (ctx) {
        this.pieInstance = new Chart(ctx, {
          type: 'pie',
          data: {
            labels: this.summary.category_breakdown.map(c => c.category_name),
            datasets: [{
              data: this.summary.category_breakdown.map(c => c.amount),
              backgroundColor: this.summary.category_breakdown.map(c => c.color || '#0d9488')
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { position: 'bottom', labels: { boxWidth: 12 } }
            }
          }
        });
      }
    }

    if (this.barChartRef && this.summary.spending_trend.length > 0) {
      if (this.barInstance) this.barInstance.destroy();
      const ctx2 = this.barChartRef.nativeElement.getContext('2d');
      if (ctx2) {
        this.barInstance = new Chart(ctx2, {
          type: 'line',
          data: {
            labels: this.summary.spending_trend.map(t => t.month),
            datasets: [
              {
                label: 'Total Expenses (₹)',
                data: this.summary.spending_trend.map(t => t.total_amount),
                borderColor: '#0d9488',
                backgroundColor: 'rgba(13, 148, 136, 0.1)',
                fill: true,
                tension: 0.3
              }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
              y: { beginAtZero: true }
            }
          }
        });
      }
    }
  }

  exportCsv() {
    window.open(this.expenseService.exportCsvUrl(), '_blank');
  }
}
