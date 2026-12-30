import { Component, OnInit, AfterViewInit, ViewChild, ElementRef, inject, effect, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Chart } from 'chart.js/auto';
import { AnalyticsService } from '../../core/services/analytics.service';
import { ExpenseService } from '../../core/services/expense.service';
import { AiService } from '../../core/services/ai.service';
import { AuthService } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';
import { DashboardSummary } from '../../core/models/analytics.model';
import { SpendingInsightsResponse } from '../../core/models/ai.model';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './dashboard.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./dashboard.component.css']
})
export class DashboardComponent implements OnInit, AfterViewInit {
  analyticsService = inject(AnalyticsService);
  expenseService = inject(ExpenseService);
  aiService = inject(AiService);
  authService = inject(AuthService);
  themeService = inject(ThemeService);

  @ViewChild('categoryChart') categoryChartRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('trendChart') trendChartRef!: ElementRef<HTMLCanvasElement>;

  summary: DashboardSummary | null = null;
  insights: SpendingInsightsResponse | null = null;
  isLoading = true;

  private catChartInstance: any;
  private trendChartInstance: any;

  constructor() {
    effect(() => {
      // Re-render charts when user switches between dark and light themes or primary colors
      const _mode = this.themeService.currentTheme();
      const _primary = this.themeService.primaryColor();
      if (this.summary) {
        setTimeout(() => this.renderCharts(), 50);
      }
    });
  }

  ngOnInit() {
    this.loadData();
  }

  ngAfterViewInit() {
    // Charts will render after data loads
  }

  loadData() {
    let lastRenderedJson = this.summary ? JSON.stringify(this.summary) : '';
    if (!this.summary) {
      this.isLoading = true;
    }
    this.analyticsService.getDashboardSummary().subscribe({
      next: data => {
        const nextJson = JSON.stringify(data);
        const changed = nextJson !== lastRenderedJson;
        this.summary = data;
        this.isLoading = false;
        if (changed) {
          lastRenderedJson = nextJson;
          setTimeout(() => this.renderCharts(), 30);
        }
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

  categoryChartMode: 'amount' | 'count' = 'amount';

  setCategoryChartMode(mode: 'amount' | 'count') {
    this.categoryChartMode = mode;
    this.renderCharts();
  }

  renderCharts() {
    if (!this.summary) return;

    const isDark = this.themeService.currentTheme() === 'dark';
    const textColor = isDark ? '#cbd5e1' : '#64748b';
    const gridColor = isDark ? 'rgba(255, 255, 255, 0.08)' : '#f1f5f9';
    const borderColor = isDark ? '#1e293b' : '#ffffff';

    // 1. Category Doughnut Chart
    if (this.categoryChartRef && this.summary.category_breakdown.length > 0) {
      if (this.catChartInstance) this.catChartInstance.destroy();

      const ctx = this.categoryChartRef.nativeElement.getContext('2d');
      if (ctx) {
        const isCount = this.categoryChartMode === 'count';
        const totalCount = this.summary.category_breakdown.reduce((acc, c) => acc + (c.count || 1), 0);
        const chartData = this.summary.category_breakdown.map(c => isCount ? (c.count || 1) : c.amount);

        this.catChartInstance = new Chart(ctx, {
          type: 'doughnut',
          data: {
            labels: this.summary.category_breakdown.map(c => c.category_name),
            datasets: [{
              data: chartData,
              backgroundColor: this.summary.category_breakdown.map(c => c.color || '#0d9488'),
              borderWidth: 2,
              borderColor: borderColor
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: {
                position: 'right',
                labels: {
                  boxWidth: 12,
                  font: { size: 12, family: 'Plus Jakarta Sans' },
                  color: textColor
                }
              },
              tooltip: {
                callbacks: {
                  label: (context: any) => {
                    const item = this.summary!.category_breakdown[context.dataIndex];
                    if (isCount) {
                      const pct = totalCount > 0 ? Math.round(((item.count || 1) / totalCount) * 100) : 0;
                      return ` ${item.category_name}: ${item.count || 1} txn${(item.count || 1) === 1 ? '' : 's'} (${pct}%)`;
                    } else {
                      return ` ${item.category_name}: ₹${Number(item.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })} (${item.percentage}%)`;
                    }
                  }
                }
              }
            },
            cutout: '68%'
          }
        });
      }
    }

    // 2. Spending Trend Bar Chart
    if (this.trendChartRef && this.summary.spending_trend.length > 0) {
      if (this.trendChartInstance) this.trendChartInstance.destroy();

      const ctx2 = this.trendChartRef.nativeElement.getContext('2d');
      const primaryHex = (typeof window !== 'undefined' ? getComputedStyle(document.documentElement).getPropertyValue('--primary').trim() : '') || '#10b981';

      if (ctx2) {
        this.trendChartInstance = new Chart(ctx2, {
          type: 'bar',
          data: {
            labels: this.summary.spending_trend.map(t => t.month),
            datasets: [
              {
                label: 'Personal (₹)',
                data: this.summary.spending_trend.map(t => t.personal_amount),
                backgroundColor: primaryHex,
                borderRadius: 6
              },
              {
                label: 'Shared / Group (₹)',
                data: this.summary.spending_trend.map(t => t.group_amount),
                backgroundColor: isDark ? 'rgba(255, 255, 255, 0.2)' : '#DDE4F0',
                borderRadius: 6
              }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
              x: {
                grid: { display: false },
                ticks: { color: textColor, font: { family: 'Plus Jakarta Sans' } }
              },
              y: {
                grid: { color: gridColor },
                ticks: { color: textColor, font: { family: 'Plus Jakarta Sans' } },
                beginAtZero: true
              }
            },
            plugins: {
              legend: {
                position: 'top',
                labels: {
                  boxWidth: 12,
                  font: { size: 12, family: 'Plus Jakarta Sans' },
                  color: textColor
                }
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

  deleteExpense(id: number) {
    if (confirm('Are you sure you want to delete this transaction?')) {
      this.expenseService.deleteExpense(id).subscribe({
        next: () => {
          this.loadData();
        },
        error: (err) => {
          console.error('Failed to delete expense', err);
          alert('Failed to delete transaction');
        }
      });
    }
  }
}

