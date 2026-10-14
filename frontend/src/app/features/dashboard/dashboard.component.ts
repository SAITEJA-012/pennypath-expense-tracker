import { Component, OnInit, AfterViewInit, ViewChild, ElementRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Chart } from 'chart.js/auto';
import { AnalyticsService } from '../../core/services/analytics.service';
import { AiService } from '../../core/services/ai.service';
import { AuthService } from '../../core/services/auth.service';
import { DashboardSummary } from '../../core/models/analytics.model';
import { SpendingInsightsResponse } from '../../core/models/ai.model';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.css']
})
export class DashboardComponent implements OnInit, AfterViewInit {
  analyticsService = inject(AnalyticsService);
  aiService = inject(AiService);
  authService = inject(AuthService);

  @ViewChild('categoryChart') categoryChartRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('trendChart') trendChartRef!: ElementRef<HTMLCanvasElement>;

  summary: DashboardSummary | null = null;
  insights: SpendingInsightsResponse | null = null;
  isLoading = true;

  private catChartInstance: any;
  private trendChartInstance: any;

  ngOnInit() {
    this.loadData();
  }

  ngAfterViewInit() {
    // Charts will render after data loads
  }

  loadData() {
    this.isLoading = true;
    this.analyticsService.getDashboardSummary().subscribe({
      next: data => {
        this.summary = data;
        this.isLoading = false;
        setTimeout(() => this.renderCharts(), 50);
      },
      error: () => {
        this.isLoading = false;
      }
    });

    this.aiService.getInsights().subscribe({
      next: data => this.insights = data,
      error: () => {}
    });
  }

  renderCharts() {
    if (!this.summary) return;

    // 1. Category Doughnut Chart
    if (this.categoryChartRef && this.summary.category_breakdown.length > 0) {
      if (this.catChartInstance) this.catChartInstance.destroy();

      const ctx = this.categoryChartRef.nativeElement.getContext('2d');
      if (ctx) {
        this.catChartInstance = new Chart(ctx, {
          type: 'doughnut',
          data: {
            labels: this.summary.category_breakdown.map(c => c.category_name),
            datasets: [{
              data: this.summary.category_breakdown.map(c => c.amount),
              backgroundColor: this.summary.category_breakdown.map(c => c.color || '#0d9488'),
              borderWidth: 2,
              borderColor: '#ffffff'
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: {
                position: 'right',
                labels: { boxWidth: 12, font: { size: 12, family: 'Plus Jakarta Sans' } }
              }
            },
            cutout: '70%'
          }
        });
      }
    }

    // 2. Spending Trend Bar Chart
    if (this.trendChartRef && this.summary.spending_trend.length > 0) {
      if (this.trendChartInstance) this.trendChartInstance.destroy();

      const ctx2 = this.trendChartRef.nativeElement.getContext('2d');
      if (ctx2) {
        this.trendChartInstance = new Chart(ctx2, {
          type: 'bar',
          data: {
            labels: this.summary.spending_trend.map(t => t.month),
            datasets: [
              {
                label: 'Personal (₹)',
                data: this.summary.spending_trend.map(t => t.personal_amount),
                backgroundColor: '#0d9488',
                borderRadius: 6
              },
              {
                label: 'Shared / Group (₹)',
                data: this.summary.spending_trend.map(t => t.group_amount),
                backgroundColor: '#38bdf8',
                borderRadius: 6
              }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
              x: { grid: { display: false } },
              y: { grid: { color: '#f1f5f9' }, beginAtZero: true }
            },
            plugins: {
              legend: {
                position: 'top',
                labels: { boxWidth: 12, font: { size: 12, family: 'Plus Jakarta Sans' } }
              }
            }
          }
        });
      }
    }
  }

  getBudgetProgressPct(): number {
    if (!this.summary || !this.summary.monthly_budget_limit || this.summary.monthly_budget_limit <= 0) return 0;
    const pct = (this.summary.total_personal_spending_this_month / this.summary.monthly_budget_limit) * 100;
    return Math.min(100, Math.round(pct));
  }
}
