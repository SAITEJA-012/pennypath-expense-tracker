import { Component, OnInit, ViewChild, ElementRef, inject, effect, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Chart } from 'chart.js/auto';
import { AnalyticsService } from '../../core/services/analytics.service';
import { GroupService } from '../../core/services/group.service';
import { ThemeService } from '../../core/services/theme.service';
import { DateInputComponent } from '../../shared/components/date-input/date-input.component';
import { ReportsResponse } from '../../core/models/analytics.model';
import { Group } from '../../core/models/group.model';

@Component({
  selector: 'app-analytics',
  standalone: true,
  imports: [CommonModule, FormsModule, DateInputComponent],
  templateUrl: './analytics.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./analytics.component.css']
})
export class AnalyticsComponent implements OnInit {
  analyticsService = inject(AnalyticsService);
  groupService = inject(GroupService);
  themeService = inject(ThemeService);

  @ViewChild('pieChart') pieChartRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('barChart') barChartRef!: ElementRef<HTMLCanvasElement>;

  report: ReportsResponse | null = null;
  groups: Group[] = [];
  isLoading = true;

  // LOV Controls
  reportScope: 'INDIVIDUAL' | 'GROUP' = 'INDIVIDUAL';
  selectedGroupId: number | null = null;

  // Date Controls
  dateFilterMode: 'SINGLE_DATE' | 'DATE_RANGE' | '1M' | '3M' | '6M' | '1Y' | 'ALL' = '6M';
  particularDate: string = this.formatDateInput(new Date());
  startDate: string = '';
  endDate: string = '';

  pieChartMode: 'amount' | 'count' = 'amount';

  private pieInstance: any;
  private barInstance: any;

  constructor() {
    effect(() => {
      const _theme = this.themeService.currentTheme();
      const _color = this.themeService.primaryColor();
      if (this.report) {
        setTimeout(() => this.renderCharts(), 50);
      }
    });
  }

  ngOnInit() {
    this.groupService.getGroups().subscribe(grps => {
      this.groups = grps || [];
    });
    this.applyPresetRange('6M');
  }

  private formatDateInput(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  onReportScopeChange() {
    if (this.reportScope === 'INDIVIDUAL') {
      this.selectedGroupId = null;
    }
    this.loadReport();
  }

  onGroupChange() {
    this.loadReport();
  }

  applyPresetRange(mode: 'SINGLE_DATE' | 'DATE_RANGE' | '1M' | '3M' | '6M' | '1Y' | 'ALL') {
    this.dateFilterMode = mode;
    const now = new Date();

    if (mode === 'SINGLE_DATE') {
      if (!this.particularDate) {
        this.particularDate = this.formatDateInput(now);
      }
      this.startDate = this.particularDate;
      this.endDate = this.particularDate;
    } else if (mode === 'DATE_RANGE') {
      if (!this.startDate || !this.endDate) {
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        this.startDate = this.formatDateInput(monthStart);
        this.endDate = this.formatDateInput(now);
      }
    } else if (mode === '1M') {
      const s = new Date(now);
      s.setMonth(now.getMonth() - 1);
      this.startDate = this.formatDateInput(s);
      this.endDate = this.formatDateInput(now);
    } else if (mode === '3M') {
      const s = new Date(now);
      s.setMonth(now.getMonth() - 3);
      this.startDate = this.formatDateInput(s);
      this.endDate = this.formatDateInput(now);
    } else if (mode === '6M') {
      const s = new Date(now);
      s.setMonth(now.getMonth() - 6);
      this.startDate = this.formatDateInput(s);
      this.endDate = this.formatDateInput(now);
    } else if (mode === '1Y') {
      const s = new Date(now);
      s.setFullYear(now.getFullYear() - 1);
      this.startDate = this.formatDateInput(s);
      this.endDate = this.formatDateInput(now);
    } else if (mode === 'ALL') {
      this.startDate = '';
      this.endDate = '';
    }

    this.loadReport();
  }

  onParticularDateChange() {
    this.dateFilterMode = 'SINGLE_DATE';
    this.startDate = this.particularDate;
    this.endDate = this.particularDate;
    this.loadReport();
  }

  onCustomRangeChange() {
    this.dateFilterMode = 'DATE_RANGE';
    this.loadReport();
  }

  loadReport() {
    this.isLoading = true;
    this.analyticsService.getReports({
      reportScope: this.reportScope,
      groupId: this.reportScope === 'GROUP' ? this.selectedGroupId : null,
      startDate: this.startDate || undefined,
      endDate: this.endDate || undefined
    }).subscribe({
      next: data => {
        this.report = data;
        this.isLoading = false;
        setTimeout(() => this.renderCharts(), 50);
      },
      error: () => {
        this.isLoading = false;
      }
    });
  }

  setPieChartMode(mode: 'amount' | 'count') {
    this.pieChartMode = mode;
    this.renderCharts();
  }

  renderCharts() {
    if (!this.report) return;

    if (this.pieInstance) {
      this.pieInstance.destroy();
      this.pieInstance = null;
    }
    if (this.barInstance) {
      this.barInstance.destroy();
      this.barInstance = null;
    }

    const isDark = this.themeService.currentTheme() === 'dark';
    const textColor = isDark ? '#cbd5e1' : '#64748b';
    const gridColor = isDark ? 'rgba(255, 255, 255, 0.08)' : '#f1f5f9';
    const primaryHex = (typeof window !== 'undefined' ? getComputedStyle(document.documentElement).getPropertyValue('--primary').trim() : '') || '#8b5cf6';

    if (this.pieChartRef && this.report.category_breakdown.length > 0) {
      const ctx = this.pieChartRef.nativeElement.getContext('2d');
      if (ctx) {
        const isCount = this.pieChartMode === 'count';
        const totalCount = this.report.category_breakdown.reduce((acc, c) => acc + (c.count || 1), 0);
        const chartData = this.report.category_breakdown.map(c => isCount ? (c.count || 1) : Number(c.amount));

        this.pieInstance = new Chart(ctx, {
          type: 'doughnut',
          data: {
            labels: this.report.category_breakdown.map(c => c.category_name),
            datasets: [{
              data: chartData,
              backgroundColor: this.report.category_breakdown.map(c => c.color || '#0d9488'),
              borderWidth: 2,
              borderColor: isDark ? '#131d31' : '#ffffff'
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '62%',
            plugins: {
              legend: {
                position: 'bottom',
                labels: { boxWidth: 12, color: textColor }
              },
              tooltip: {
                callbacks: {
                  label: (context: any) => {
                    const item = this.report!.category_breakdown[context.dataIndex];
                    if (isCount) {
                      const pct = totalCount > 0 ? Math.round(((item.count || 1) / totalCount) * 100) : 0;
                      return ` ${item.category_name}: ${item.count || 1} txn${(item.count || 1) === 1 ? '' : 's'} (${pct}%)`;
                    } else {
                      return ` ${item.category_name}: ₹${Number(item.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })} (${item.percentage}%)`;
                    }
                  }
                }
              }
            }
          }
        });
      }
    }

    if (this.barChartRef && this.report.trend.length > 0) {
      const ctx2 = this.barChartRef.nativeElement.getContext('2d');
      if (ctx2) {
        const datasets: any[] = [];
        if (this.report.report_scope === 'INDIVIDUAL') {
          datasets.push(
            {
              label: 'Personal (₹)',
              data: this.report.trend.map(t => Number(t.personal_amount)),
              backgroundColor: primaryHex,
              borderRadius: 6
            },
            {
              label: 'Group Splits (₹)',
              data: this.report.trend.map(t => Number(t.group_amount)),
              backgroundColor: '#10b981',
              borderRadius: 6
            }
          );
        } else {
          datasets.push({
            label: 'Group Spend (₹)',
            data: this.report.trend.map(t => Number(t.total_amount)),
            backgroundColor: primaryHex,
            borderRadius: 6
          });
        }

        const formatTrendLabel = (label: string) =>
          /^\d{4}-\d{2}-\d{2}$/.test(label) ? label.split('-').reverse().join('/') : label;

        this.barInstance = new Chart(ctx2, {
          type: 'bar',
          data: {
            labels: this.report.trend.map(t => formatTrendLabel(t.month)),
            datasets
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
              x: {
                stacked: this.report.report_scope === 'INDIVIDUAL',
                grid: { display: false },
                ticks: { color: textColor }
              },
              y: {
                stacked: this.report.report_scope === 'INDIVIDUAL',
                beginAtZero: true,
                grid: { color: gridColor },
                ticks: { color: textColor }
              }
            },
            plugins: {
              legend: {
                labels: { color: textColor }
              }
            }
          }
        });
      }
    }
  }

  exportCsv() {
    if (!this.report) return;
    const rows: string[] = [];
    rows.push(['Date', 'Title', 'Category', 'Scope', 'Group', 'Paid By', 'Total Bill (INR)', 'Effective Spend (INR)'].join(','));

    for (const t of this.report.transactions) {
      const isoDate = (t.date || '').slice(0, 10);
      const formattedDate = /^\d{4}-\d{2}-\d{2}$/.test(isoDate) ? isoDate.split('-').reverse().join('/') : isoDate;
      rows.push([
        `"${formattedDate}"`,
        `"${(t.title || '').replace(/"/g, '""')}"`,
        `"${(t.category_name || '').replace(/"/g, '""')}"`,
        `"${t.scope}"`,
        `"${(t.group_name || '-').replace(/"/g, '""')}"`,
        `"${(t.payer_name || '').replace(/"/g, '""')}"`,
        Number(t.total_bill_amount).toFixed(2),
        Number(t.effective_amount).toFixed(2)
      ].join(','));
    }

    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const scopeLabel = this.reportScope === 'GROUP' ? 'Group' : 'Individual';
    const dateTag = this.startDate ? `${this.startDate}_${this.endDate || this.startDate}` : 'AllTime';
    a.download = `PennyPath_${scopeLabel}_Report_${dateTag}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
}
