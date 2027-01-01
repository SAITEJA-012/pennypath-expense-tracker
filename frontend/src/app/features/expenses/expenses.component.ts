import { Component, OnInit, HostListener, inject, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ExpenseService } from '../../core/services/expense.service';
import { SettlementService } from '../../core/services/settlement.service';
import { AuthService } from '../../core/services/auth.service';
import { Expense, ExpenseCategory } from '../../core/models/expense.model';
import { Settlement } from '../../core/models/settlement.model';
import { QuickAddModalComponent } from '../../shared/components/quick-add-modal/quick-add-modal.component';

export interface CalendarDay {
  dayNumber: number;
  date: Date;
  dateString: string; // YYYY-MM-DD
  isCurrentMonth: boolean;
  isToday: boolean;
  isSelected: boolean;
  cashIn: number;
  cashOut: number;
  transactions: CalendarTransaction[];
}

export interface CalendarTransaction {
  id: number;
  type: 'IN' | 'OUT';
  title: string;
  categoryName?: string;
  categoryIcon?: string;
  amount: number;
  timeString?: string;
  merchant?: string;
  notes?: string;
  scope: string; // 'Personal' | 'Group' | 'Trip'
  receiptUrl?: string;
  isSettlement?: boolean;
  canDelete?: boolean;
}

export interface DateGroupedExpenses {
  dateString: string;
  formattedDate: string;
  totalIn: number;
  totalOut: number;
  items: ExpenseItemWithFlow[];
}

export interface ExpenseItemWithFlow extends Expense {
  flowType: 'IN' | 'OUT';
  timeString: string;
  effectiveAmount: number;
}

@Component({
  selector: 'app-expenses',
  standalone: true,
  imports: [CommonModule, FormsModule, QuickAddModalComponent],
  templateUrl: './expenses.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./expenses.component.css']
})
export class ExpensesComponent implements OnInit {
  expenseService = inject(ExpenseService);
  settlementService = inject(SettlementService);
  authService = inject(AuthService);
  private route = inject(ActivatedRoute);

  expenses: Expense[] = [];
  allSettlements: Settlement[] = [];
  categories: ExpenseCategory[] = [];
  isLoading = true;

  // View Mode: 'calendar' | 'ledger' | 'table'
  viewMode: 'calendar' | 'ledger' | 'table' = 'calendar';

  // Calendar specific state
  currentDate = new Date();
  selectedDate: Date = new Date();
  calendarDays: CalendarDay[] = [];
  selectedDayData: CalendarDay | null = null;
  weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  // Period Preset Dropdown & Custom Date Range Picker
  periodPreset: 'SELECT_DATE' | 'LAST_7' | 'LAST_30' | 'LAST_6_MONTHS' | 'LAST_1_YEAR' | 'CUSTOM' = 'SELECT_DATE';
  showPeriodDropdown = false;
  showCustomDatePicker = false;
  pickerCurrentMonth: Date = new Date();
  customRangeStart: Date | null = null;
  customRangeEnd: Date | null = null;
  customDateInputText = '';
  pickerWeekdays = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  pickerDays: Array<{
    dayNumber: number;
    date: Date;
    isCurrentMonth: boolean;
    isToday: boolean;
    isSelected: boolean;
    inRange: boolean;
  }> = [];

  // Scope Filter: ALL, PERSONAL, SHARED
  filterTab: 'ALL' | 'PERSONAL' | 'SHARED' = 'ALL';
  selectedCategory: number | null = null;
  searchQuery = '';
  startDate = '';
  endDate = '';

  // CashBook Totals
  totalCashIn = 0;
  totalCashOut = 0;
  netBalance = 0;

  // Date Grouped for CashBook Ledger
  groupedExpenses: DateGroupedExpenses[] = [];

  // Modal controls
  showQuickAddModal = false;
  quickAddType: 'IN' | 'OUT' = 'OUT';
  quickAddDate = new Date().toISOString().substring(0, 10);

  // Selected expense for details or delete
  selectedExpense: Expense | null = null;
  showReceiptModal = false;
  receiptModalUrl = '';

  ngOnInit() {
    // Initialize custom date range to current month
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    this.customRangeStart = startOfMonth;
    this.customRangeEnd = endOfMonth;
    this.customDateInputText = `${this.formatDisplayDate(startOfMonth)} - ${this.formatDisplayDate(endOfMonth)}`;
    this.pickerCurrentMonth = new Date(now);
    this.buildPickerDays();
    this.periodPreset = 'SELECT_DATE';
    this.startDate = '';
    this.endDate = '';

    this.route.queryParams.subscribe(params => {
      if (params['view'] && (params['view'] === 'calendar' || params['view'] === 'ledger' || params['view'] === 'table')) {
        this.viewMode = params['view'];
      }
      if (params['search']) this.searchQuery = params['search'];
      if (params['category']) this.selectedCategory = Number(params['category']);
      this.loadCategories();
      this.loadData();
    });
  }

  loadCategories() {
    this.expenseService.getCategories().subscribe(cats => this.categories = cats);
  }

  get monthName(): string {
    return this.currentDate.toLocaleString('default', { month: 'long', year: 'numeric' });
  }

  get dateRangeText(): string {
    const year = this.currentDate.getFullYear();
    const month = this.currentDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);

    const pad = (n: number) => n < 10 ? '0' + n : '' + n;
    const format = (d: Date) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;

    return `< ${format(firstDay)} -> ${format(lastDay)} >`;
  }

  prevMonth() {
    this.currentDate = new Date(this.currentDate.getFullYear(), this.currentDate.getMonth() - 1, 1);
    this.loadData();
  }

  nextMonth() {
    this.currentDate = new Date(this.currentDate.getFullYear(), this.currentDate.getMonth() + 1, 1);
    this.loadData();
  }

  goToToday() {
    this.currentDate = new Date();
    this.selectedDate = new Date();
    this.loadData();
  }

  selectDay(day: CalendarDay) {
    this.selectedDate = day.date;
    this.calendarDays.forEach(d => d.isSelected = (d.dateString === day.dateString));
    this.selectedDayData = day;
  }

  get activePresetLabel(): string {
    switch (this.periodPreset) {
      case 'SELECT_DATE': return 'Select Date';
      case 'LAST_7': return 'Last 7 Days';
      case 'LAST_30': return 'Last 30 Days';
      case 'LAST_6_MONTHS': return 'Last 6 Months';
      case 'LAST_1_YEAR': return 'Last 1 Year';
      case 'CUSTOM': return 'Custom Dates';
      default: return 'Select Date';
    }
  }

  get pickerMonthName(): string {
    return this.pickerCurrentMonth.toLocaleString('default', { month: 'long' });
  }

  get pickerYear(): number {
    return this.pickerCurrentMonth.getFullYear();
  }

  togglePeriodDropdown(event?: MouseEvent) {
    if (event) event.stopPropagation();
    this.showPeriodDropdown = !this.showPeriodDropdown;
    if (this.showPeriodDropdown) {
      this.showCustomDatePicker = false;
    }
  }

  selectPreset(preset: 'SELECT_DATE' | 'LAST_7' | 'LAST_30' | 'LAST_6_MONTHS' | 'LAST_1_YEAR' | 'CUSTOM', event?: MouseEvent) {
    if (event) event.stopPropagation();
    this.periodPreset = preset;
    this.showPeriodDropdown = false;
    const now = new Date();

    if (preset === 'SELECT_DATE') {
      this.clearPeriodFilter();
    } else if (preset === 'LAST_7') {
      const start = new Date(now);
      start.setDate(now.getDate() - 7);
      this.startDate = this.formatDate(start);
      this.endDate = this.formatDate(now);
      this.customDateInputText = `${this.formatDisplayDate(start)} - ${this.formatDisplayDate(now)}`;
      this.showCustomDatePicker = false;
      this.loadData();
    } else if (preset === 'LAST_30') {
      const start = new Date(now);
      start.setDate(now.getDate() - 30);
      this.startDate = this.formatDate(start);
      this.endDate = this.formatDate(now);
      this.customDateInputText = `${this.formatDisplayDate(start)} - ${this.formatDisplayDate(now)}`;
      this.showCustomDatePicker = false;
      this.loadData();
    } else if (preset === 'LAST_6_MONTHS') {
      const start = new Date(now);
      start.setMonth(now.getMonth() - 6);
      this.startDate = this.formatDate(start);
      this.endDate = this.formatDate(now);
      this.customDateInputText = `${this.formatDisplayDate(start)} - ${this.formatDisplayDate(now)}`;
      this.showCustomDatePicker = false;
      this.loadData();
    } else if (preset === 'LAST_1_YEAR') {
      const start = new Date(now);
      start.setFullYear(now.getFullYear() - 1);
      this.startDate = this.formatDate(start);
      this.endDate = this.formatDate(now);
      this.customDateInputText = `${this.formatDisplayDate(start)} - ${this.formatDisplayDate(now)}`;
      this.showCustomDatePicker = false;
      this.loadData();
    } else if (preset === 'CUSTOM') {
      if (!this.customRangeStart || !this.customRangeEnd) {
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);
        this.customRangeStart = startOfMonth;
        this.customRangeEnd = endOfMonth;
        this.customDateInputText = `${this.formatDisplayDate(startOfMonth)} - ${this.formatDisplayDate(endOfMonth)}`;
      }
      this.pickerCurrentMonth = this.customRangeStart ? new Date(this.customRangeStart) : new Date();
      this.buildPickerDays();
      this.showCustomDatePicker = true;
    }
  }

  clearPeriodFilter(event?: MouseEvent) {
    if (event) event.stopPropagation();
    this.periodPreset = 'SELECT_DATE';
    this.startDate = '';
    this.endDate = '';
    this.customRangeStart = null;
    this.customRangeEnd = null;
    this.customDateInputText = '';
    this.showCustomDatePicker = false;
    this.showPeriodDropdown = false;
    this.loadData();
  }

  onGoClick(event?: MouseEvent) {
    if (event) event.stopPropagation();
    if (this.periodPreset === 'CUSTOM') {
      this.applyCustomDates();
    } else {
      this.loadData();
    }
  }

  toggleCustomDatePicker(event?: MouseEvent) {
    if (event) event.stopPropagation();
    this.showCustomDatePicker = !this.showCustomDatePicker;
    if (this.showCustomDatePicker) {
      this.showPeriodDropdown = false;
      this.buildPickerDays();
    }
  }

  prevPickerMonth(event?: MouseEvent) {
    if (event) event.stopPropagation();
    this.pickerCurrentMonth = new Date(this.pickerCurrentMonth.getFullYear(), this.pickerCurrentMonth.getMonth() - 1, 1);
    this.buildPickerDays();
  }

  nextPickerMonth(event?: MouseEvent) {
    if (event) event.stopPropagation();
    this.pickerCurrentMonth = new Date(this.pickerCurrentMonth.getFullYear(), this.pickerCurrentMonth.getMonth() + 1, 1);
    this.buildPickerDays();
  }

  formatDisplayDate(d: Date): string {
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const y = d.getFullYear();
    return `${m}/${day}/${y}`;
  }

  buildPickerDays() {
    const year = this.pickerCurrentMonth.getFullYear();
    const month = this.pickerCurrentMonth.getMonth();

    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);

    const startDayOfWeek = firstDay.getDay(); // 0 = Sun
    const totalDays = lastDay.getDate();
    const daysInPrev = new Date(year, month, 0).getDate();

    const cells: any[] = [];
    const today = new Date();

    // Previous month trailing days
    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      const dNum = daysInPrev - i;
      const d = new Date(year, month - 1, dNum);
      cells.push({
        dayNumber: dNum,
        date: d,
        isCurrentMonth: false,
        isToday: this.isSameDay(d, today),
        isSelected: this.isDaySelected(d),
        inRange: this.isDayInRange(d)
      });
    }

    // Current month days
    for (let dNum = 1; dNum <= totalDays; dNum++) {
      const d = new Date(year, month, dNum);
      cells.push({
        dayNumber: dNum,
        date: d,
        isCurrentMonth: true,
        isToday: this.isSameDay(d, today),
        isSelected: this.isDaySelected(d),
        inRange: this.isDayInRange(d)
      });
    }

    // Trailing days to complete full grid
    const remaining = 7 - (cells.length % 7);
    if (remaining < 7) {
      for (let dNum = 1; dNum <= remaining; dNum++) {
        const d = new Date(year, month + 1, dNum);
        cells.push({
          dayNumber: dNum,
          date: d,
          isCurrentMonth: false,
          isToday: this.isSameDay(d, today),
          isSelected: this.isDaySelected(d),
          inRange: this.isDayInRange(d)
        });
      }
    }

    this.pickerDays = cells;
  }

  isSameDay(d1: Date | null, d2: Date | null): boolean {
    if (!d1 || !d2) return false;
    return d1.getFullYear() === d2.getFullYear() &&
           d1.getMonth() === d2.getMonth() &&
           d1.getDate() === d2.getDate();
  }

  isDaySelected(d: Date): boolean {
    if (this.customRangeStart && this.isSameDay(d, this.customRangeStart)) return true;
    if (this.customRangeEnd && this.isSameDay(d, this.customRangeEnd)) return true;
    return false;
  }

  isDayInRange(d: Date): boolean {
    if (!this.customRangeStart || !this.customRangeEnd) return false;
    const time = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const start = new Date(this.customRangeStart.getFullYear(), this.customRangeStart.getMonth(), this.customRangeStart.getDate()).getTime();
    const end = new Date(this.customRangeEnd.getFullYear(), this.customRangeEnd.getMonth(), this.customRangeEnd.getDate()).getTime();
    return time >= start && time <= end;
  }

  selectPickerDate(cell: any, event?: MouseEvent) {
    if (event) event.stopPropagation();
    const d: Date = cell.date;

    if (!this.customRangeStart || (this.customRangeStart && this.customRangeEnd)) {
      this.customRangeStart = d;
      this.customRangeEnd = null;
      this.customDateInputText = this.formatDisplayDate(d);
    } else {
      let start = this.customRangeStart;
      let end = d;
      if (end < start) {
        const tmp = start;
        start = end;
        end = tmp;
      }
      this.customRangeStart = start;
      this.customRangeEnd = end;
      this.customDateInputText = `${this.formatDisplayDate(start)} - ${this.formatDisplayDate(end)}`;
      this.startDate = this.formatDate(start);
      this.endDate = this.formatDate(end);
      this.loadData();
    }

    this.buildPickerDays();
  }

  applyCustomDates(event?: MouseEvent) {
    if (event) event.stopPropagation();
    if (this.customRangeStart) {
      const start = this.customRangeStart;
      const end = this.customRangeEnd || this.customRangeStart;
      this.startDate = this.formatDate(start);
      this.endDate = this.formatDate(end);
      this.customDateInputText = `${this.formatDisplayDate(start)} - ${this.formatDisplayDate(end)}`;
      this.showCustomDatePicker = false;
      this.showPeriodDropdown = false;
      this.loadData();
    }
  }

  setTodayRange(event?: MouseEvent) {
    if (event) event.stopPropagation();
    const today = new Date();
    this.customRangeStart = today;
    this.customRangeEnd = today;
    this.startDate = this.formatDate(today);
    this.endDate = this.formatDate(today);
    this.customDateInputText = `${this.formatDisplayDate(today)} - ${this.formatDisplayDate(today)}`;
    this.periodPreset = 'CUSTOM';
    this.pickerCurrentMonth = new Date(today);
    this.buildPickerDays();
  }

  @HostListener('document:click', ['$event'])
  onDocClick(event: MouseEvent) {
    const target = event.target as HTMLElement;
    const periodWrapper = target.closest('.period-picker-container');
    if (!periodWrapper) {
      this.showPeriodDropdown = false;
      this.showCustomDatePicker = false;
    }
  }

  setPeriodFilter(period: 'ALL' | 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY') {
    if (period === 'ALL') {
      this.clearPeriodFilter();
    } else if (period === 'DAILY' || period === 'WEEKLY') {
      this.selectPreset('LAST_7');
    } else if (period === 'MONTHLY') {
      this.selectPreset('LAST_30');
    } else if (period === 'YEARLY') {
      this.selectPreset('LAST_1_YEAR');
    }
  }

  private formatDate(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private formatDateKey(d: Date): string {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private extractDateKey(dateVal: any): string {
    if (!dateVal) return this.formatDate(new Date());
    if (typeof dateVal === 'string' && dateVal.length >= 10) {
      return dateVal.substring(0, 10);
    }
    const d = new Date(dateVal);
    return this.formatDate(d);
  }

  loadData() {
    this.isLoading = true;
    const personalOnly = this.filterTab === 'PERSONAL';

    let fetchStartDate: string | undefined = undefined;
    let fetchEndDate: string | undefined = undefined;

    if (this.viewMode === 'calendar') {
      // In calendar view, cover the active month + padding days
      const year = this.currentDate.getFullYear();
      const month = this.currentDate.getMonth();
      const start = new Date(year, month - 1, 20);
      const end = new Date(year, month + 2, 10);
      fetchStartDate = start.toISOString();
      fetchEndDate = end.toISOString();
    } else {
      if (this.startDate) fetchStartDate = new Date(this.startDate).toISOString();
      if (this.endDate) fetchEndDate = new Date(this.endDate + 'T23:59:59').toISOString();
    }

    this.expenseService.getExpenses({
      personalOnly: personalOnly,
      categoryId: this.selectedCategory || undefined,
      search: this.searchQuery.trim() || undefined,
      startDate: fetchStartDate,
      endDate: fetchEndDate,
      limit: 1000
    }).subscribe({
      next: data => {
        const list = data || [];
        if (this.filterTab === 'SHARED') {
          this.expenses = list.filter(e => (e.group_id || e.trip_id) && this.isUserParticipatingInExpense(e));
        } else if (this.filterTab === 'PERSONAL') {
          this.expenses = list.filter(e => !e.group_id && !e.trip_id);
        } else {
          this.expenses = list.filter(e => this.isUserParticipatingInExpense(e));
        }

        // Also fetch settlement transactions to compute complete cashbook
        this.settlementService.getHistory().subscribe({
          next: settlements => {
            this.allSettlements = settlements;
            this.processAllTransactions();
            this.isLoading = false;
          },
          error: () => {
            this.allSettlements = [];
            this.processAllTransactions();
            this.isLoading = false;
          }
        });
      },
      error: () => {
        this.isLoading = false;
      }
    });
  }

  processAllTransactions() {
    this.computeCashBookLedger();
    this.buildCalendar();
  }

  isUserParticipatingInExpense(exp: Expense): boolean {
    if (!exp.group_id && !exp.trip_id) return true;
    if (!exp.splits || exp.splits.length === 0) return true;
    const curUserId = this.authService.currentUser()?.id;
    return exp.splits.some(s => s.user_id === curUserId);
  }

  getEffectiveUserAmount(exp: Expense): number {
    if (!exp.group_id && !exp.trip_id) {
      return Number(exp.amount || 0);
    }
    if (exp.splits && exp.splits.length > 0) {
      const curUserId = this.authService.currentUser()?.id;
      const mySplit = exp.splits.find(s => s.user_id === curUserId);
      return mySplit ? Number(mySplit.allocated_amount || 0) : 0;
    }
    return Number(exp.amount || 0);
  }

  canManageExpense(exp: Expense): boolean {
    const uid = this.authService.currentUser()?.id;
    return !!uid && exp.creator_id === uid;
  }

  computeCashBookLedger() {
    let inSum = 0;
    let outSum = 0;

    const dateMap = new Map<string, ExpenseItemWithFlow[]>();

    this.expenses.forEach(exp => {
      const expDate = new Date(exp.date);
      const key = this.extractDateKey(exp.date);

      const catName = exp.category?.name || '';
      const isIncome = catName.toLowerCase().includes('income') ||
                       catName.toLowerCase().includes('salary') ||
                       catName.toLowerCase().includes('dividend') ||
                       catName.toLowerCase().includes('deposit');

      const flowType: 'IN' | 'OUT' = isIncome ? 'IN' : 'OUT';
      const amt = this.getEffectiveUserAmount(exp);

      if (flowType === 'IN') {
        inSum += amt;
      } else {
        outSum += amt;
      }

      const itemWithFlow: ExpenseItemWithFlow = {
        ...exp,
        flowType,
        effectiveAmount: amt,
        timeString: expDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };

      if (!dateMap.has(key)) {
        dateMap.set(key, []);
      }
      dateMap.get(key)!.push(itemWithFlow);
    });

    if (this.viewMode !== 'calendar') {
      this.totalCashIn = inSum;
      this.totalCashOut = outSum;
      this.netBalance = inSum - outSum;
    }

    // Convert map to sorted groups (newest date first)
    const groups: DateGroupedExpenses[] = [];
    const sortedKeys = Array.from(dateMap.keys()).sort((a, b) => b.localeCompare(a));

    sortedKeys.forEach(k => {
      const items = dateMap.get(k)!;
      const totalIn = items.filter(i => i.flowType === 'IN').reduce((acc, i) => acc + i.effectiveAmount, 0);
      const totalOut = items.filter(i => i.flowType === 'OUT').reduce((acc, i) => acc + i.effectiveAmount, 0);
      const dObj = new Date(k);

      groups.push({
        dateString: k,
        formattedDate: `${dObj.toLocaleDateString('en-GB', { weekday: 'short' })}, ${String(dObj.getDate()).padStart(2, '0')}/${String(dObj.getMonth() + 1).padStart(2, '0')}/${dObj.getFullYear()}`,
        totalIn,
        totalOut,
        items
      });
    });

    this.groupedExpenses = groups;
  }

  buildCalendar() {
    const year = this.currentDate.getFullYear();
    const month = this.currentDate.getMonth();

    const firstDayOfMonth = new Date(year, month, 1);
    const lastDayOfMonth = new Date(year, month + 1, 0);

    const startDayOfWeek = firstDayOfMonth.getDay();
    const totalDaysInMonth = lastDayOfMonth.getDate();

    const todayStr = this.formatDateKey(new Date());
    const selectedStr = this.formatDateKey(this.selectedDate);

    // Group transactions by YYYY-MM-DD
    const txMap = new Map<string, CalendarTransaction[]>();
    const currentUserId = this.authService.currentUser()?.id;

    // 1. Process expenses
    this.expenses.forEach(exp => {
      const expDate = new Date(exp.date);
      const key = this.extractDateKey(exp.date);

      const catName = exp.category?.name || '';
      const isIncomeCat = catName.toLowerCase().includes('income') ||
                          catName.toLowerCase().includes('salary') ||
                          catName.toLowerCase().includes('dividend') ||
                          catName.toLowerCase().includes('deposit');

      const type: 'IN' | 'OUT' = isIncomeCat ? 'IN' : 'OUT';

      const tx: CalendarTransaction = {
        id: exp.id,
        type,
        title: exp.title,
        categoryName: exp.category?.name,
        categoryIcon: exp.category?.icon || 'receipt',
        amount: this.getEffectiveUserAmount(exp),
        timeString: expDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        merchant: exp.merchant,
        notes: exp.notes,
        scope: exp.group_id ? 'Group Split' : (exp.trip_id ? 'Trip Split' : 'Personal'),
        receiptUrl: exp.receipt_url,
        isSettlement: false,
        canDelete: exp.creator_id === currentUserId
      };

      if (!txMap.has(key)) {
        txMap.set(key, []);
      }
      txMap.get(key)!.push(tx);
    });

    // 2. Process settlements if completed (excluded when viewing Personal-only expenses)
    if (this.filterTab !== 'PERSONAL') {
      this.allSettlements.forEach(set => {
        if (set.status !== 'COMPLETED') return;
      const setDate = new Date(set.settled_at || set.created_at);
      const key = this.extractDateKey(set.settled_at || set.created_at);

      let type: 'IN' | 'OUT' | null = null;
      if (set.payee_id === currentUserId) {
        type = 'IN';
      } else if (set.payer_id === currentUserId) {
        type = 'OUT';
      }

      if (type) {
        const tx: CalendarTransaction = {
          id: set.id + 100000,
          type,
          title: `Settlement: ${set.payer?.full_name || 'Member'} → ${set.payee?.full_name || 'Member'}`,
          categoryName: 'Settlement',
          categoryIcon: 'payments',
          amount: Number(set.amount),
          timeString: setDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          notes: set.proof_note,
          scope: set.group_id ? 'Group' : 'Trip',
          isSettlement: true
        };

        if (!txMap.has(key)) {
          txMap.set(key, []);
        }
          txMap.get(key)!.push(tx);
        }
      });
    }

    const days: CalendarDay[] = [];
    let monthIn = 0;
    let monthOut = 0;

    // Previous month trailing days
    const prevMonthLastDay = new Date(year, month, 0).getDate();
    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      const d = new Date(year, month - 1, prevMonthLastDay - i);
      const dStr = this.formatDateKey(d);
      const txs = txMap.get(dStr) || [];
      const cashIn = txs.filter(t => t.type === 'IN').reduce((acc, t) => acc + t.amount, 0);
      const cashOut = txs.filter(t => t.type === 'OUT').reduce((acc, t) => acc + t.amount, 0);

      days.push({
        dayNumber: d.getDate(),
        date: d,
        dateString: dStr,
        isCurrentMonth: false,
        isToday: dStr === todayStr,
        isSelected: dStr === selectedStr,
        cashIn,
        cashOut,
        transactions: txs
      });
    }

    // Current month days
    for (let dayNum = 1; dayNum <= totalDaysInMonth; dayNum++) {
      const d = new Date(year, month, dayNum);
      const dStr = this.formatDateKey(d);
      const txs = txMap.get(dStr) || [];

      const cashIn = txs.filter(t => t.type === 'IN').reduce((acc, t) => acc + t.amount, 0);
      const cashOut = txs.filter(t => t.type === 'OUT').reduce((acc, t) => acc + t.amount, 0);

      monthIn += cashIn;
      monthOut += cashOut;

      days.push({
        dayNumber: dayNum,
        date: d,
        dateString: dStr,
        isCurrentMonth: true,
        isToday: dStr === todayStr,
        isSelected: dStr === selectedStr,
        cashIn,
        cashOut,
        transactions: txs
      });
    }

    // Next month leading days
    const totalCells = days.length <= 35 ? 35 : 42;
    const remainingDays = totalCells - days.length;
    for (let dayNum = 1; dayNum <= remainingDays; dayNum++) {
      const d = new Date(year, month + 1, dayNum);
      const dStr = this.formatDateKey(d);
      const txs = txMap.get(dStr) || [];
      const cashIn = txs.filter(t => t.type === 'IN').reduce((acc, t) => acc + t.amount, 0);
      const cashOut = txs.filter(t => t.type === 'OUT').reduce((acc, t) => acc + t.amount, 0);

      days.push({
        dayNumber: dayNum,
        date: d,
        dateString: dStr,
        isCurrentMonth: false,
        isToday: dStr === todayStr,
        isSelected: dStr === selectedStr,
        cashIn,
        cashOut,
        transactions: txs
      });
    }

    this.calendarDays = days;

    if (this.viewMode === 'calendar') {
      this.totalCashIn = monthIn;
      this.totalCashOut = monthOut;
      this.netBalance = monthIn - monthOut;
    }

    // Update selectedDayData
    this.selectedDayData = this.calendarDays.find(d => d.dateString === selectedStr) ||
                           this.calendarDays.find(d => d.isToday) ||
                           this.calendarDays[0];
  }

  setViewMode(mode: 'calendar' | 'ledger' | 'table') {
    this.viewMode = mode;
    this.loadData();
  }

  openQuickAdd(type: 'IN' | 'OUT', dateString?: string) {
    this.quickAddType = type;
    this.quickAddDate = dateString || this.selectedDayData?.dateString || new Date().toISOString().substring(0, 10);
    this.showQuickAddModal = true;
  }

  onExpenseCreated() {
    this.showQuickAddModal = false;
    this.loadData();
  }

  setTab(tab: 'ALL' | 'PERSONAL' | 'SHARED') {
    this.filterTab = tab;
    this.loadData();
  }

  deleteExpense(id: number) {
    if (confirm('Are you sure you want to delete this transaction?')) {
      this.expenseService.deleteExpense(id).subscribe({
        next: () => {
          this.loadData();
        }
      });
    }
  }

  viewReceipt(url: string) {
    this.receiptModalUrl = url;
    this.showReceiptModal = true;
  }

  exportCsv() {
    window.open(this.expenseService.exportCsvUrl(), '_blank');
  }

  exportExcel() {
    const csvRows: string[] = [];
    csvRows.push(['Date', 'Type', 'Title', 'Category', 'Scope', 'Amount (INR)'].join(','));

    this.calendarDays
      .filter(d => d.isCurrentMonth && d.transactions.length > 0)
      .forEach(d => {
        d.transactions.forEach(t => {
          const displayDate = /^\d{4}-\d{2}-\d{2}$/.test(d.dateString)
            ? d.dateString.split('-').reverse().join('/')
            : d.dateString;
          csvRows.push([
            `"${displayDate}"`,
            `"${t.type === 'IN' ? 'Cash In' : 'Cash Out'}"`,
            `"${t.title.replace(/"/g, '""')}"`,
            `"${(t.categoryName || '').replace(/"/g, '""')}"`,
            `"${t.scope}"`,
            t.amount
          ].join(','));
        });
      });

    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `PennyPath_Report_${this.currentDate.getFullYear()}_${this.currentDate.getMonth() + 1}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  printReport() {
    window.print();
  }

  getTotalAmount(): number {
    return this.expenses.reduce((sum, e) => sum + this.getEffectiveUserAmount(e), 0);
  }
}
