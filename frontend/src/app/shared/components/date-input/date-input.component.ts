import {
  Component,
  forwardRef,
  Input,
  ViewChild,
  ElementRef,
  HostListener,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  inject
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ControlValueAccessor, NG_VALUE_ACCESSOR, FormsModule } from '@angular/forms';

interface CalendarCell {
  day: number;
  month: number;
  year: number;
  iso: string;
  isCurrentMonth: boolean;
  isToday: boolean;
  isSelected: boolean;
}

@Component({
  selector: 'app-date-input',
  standalone: true,
  imports: [CommonModule, FormsModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => DateInputComponent),
      multi: true
    }
  ],
  template: `
    <div #wrapRef class="date-input-wrap" [class.is-disabled]="disabled" [class.is-open]="isOpen">
      <input
        #textInput
        type="text"
        class="form-input date-text-input"
        [value]="displayValue"
        [placeholder]="placeholder"
        [disabled]="disabled"
        [required]="required"
        inputmode="numeric"
        maxlength="10"
        autocomplete="off"
        spellcheck="false"
        (keydown)="onKeyDown($event)"
        (input)="onTextInput($event)"
        (blur)="onBlur()"
        aria-label="Date in DD/MM/YYYY format"
      />
      <button
        type="button"
        class="date-picker-btn"
        [disabled]="disabled"
        (click)="toggleCalendar($event)"
        title="Choose date"
        aria-label="Toggle calendar"
        [attr.aria-expanded]="isOpen"
      >
        <span class="material-symbols-outlined">calendar_today</span>
      </button>
    </div>

    @if (isOpen) {
      <div
        class="calendar-popover"
        [ngStyle]="popoverStyle"
        (mousedown)="$event.stopPropagation()"
        (click)="$event.stopPropagation()"
        role="dialog"
        aria-label="Select date"
      >
        <div class="cal-header">
          <div class="cal-month-year">
            <select
              class="cal-select"
              [ngModel]="viewMonth"
              (ngModelChange)="onViewMonthChange($event)"
              aria-label="Month"
            >
              @for (m of monthNames; track $index) {
                <option [ngValue]="$index">{{ m }}</option>
              }
            </select>
            <select
              class="cal-select cal-year-select"
              [ngModel]="viewYear"
              (ngModelChange)="onViewYearChange($event)"
              aria-label="Year"
            >
              @for (y of yearOptions; track y) {
                <option [ngValue]="y">{{ y }}</option>
              }
            </select>
          </div>
          <div class="cal-nav-btns">
            <button type="button" class="cal-nav-btn" (click)="shiftMonth(-1)" title="Previous month" aria-label="Previous month">
              <span class="material-symbols-outlined">chevron_left</span>
            </button>
            <button type="button" class="cal-nav-btn" (click)="shiftMonth(1)" title="Next month" aria-label="Next month">
              <span class="material-symbols-outlined">chevron_right</span>
            </button>
          </div>
        </div>

        <div class="cal-weekdays">
          @for (wd of weekdays; track wd) {
            <span>{{ wd }}</span>
          }
        </div>

        <div class="cal-grid">
          @for (cell of calendarCells; track cell.iso) {
            <button
              type="button"
              class="cal-day"
              [class.is-outside]="!cell.isCurrentMonth"
              [class.is-today]="cell.isToday"
              [class.is-selected]="cell.isSelected"
              (click)="selectDate(cell.iso)"
            >
              {{ cell.day }}
            </button>
          }
        </div>

        <div class="cal-footer">
          <button type="button" class="cal-footer-btn cal-clear-btn" (click)="clearDate()">Clear</button>
          <button type="button" class="cal-footer-btn cal-today-btn" (click)="selectToday()">Today</button>
        </div>
      </div>
    }
  `,
  styles: [`
    :host {
      display: block;
      width: 100%;
    }
    .date-input-wrap {
      position: relative;
      display: flex;
      align-items: center;
      width: 100%;
    }
    .date-text-input {
      padding-right: 38px !important;
      font-variant-numeric: tabular-nums;
      letter-spacing: 0.02em;
    }
    .date-picker-btn {
      position: absolute;
      right: 4px;
      top: 50%;
      transform: translateY(-50%);
      width: 30px;
      height: 30px;
      border: none;
      background: transparent;
      color: var(--text-muted);
      border-radius: var(--radius-sm, 6px);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      padding: 0;
      transition: background-color 0.15s ease, color 0.15s ease;
    }
    .date-picker-btn:hover:not(:disabled),
    .date-input-wrap.is-open .date-picker-btn {
      background: var(--bg-hover);
      color: var(--primary);
    }
    .date-picker-btn .material-symbols-outlined {
      font-size: 17px;
      pointer-events: none;
    }
    .date-input-wrap.is-disabled .date-picker-btn {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .calendar-popover {
      position: fixed;
      z-index: 3000;
      width: 260px;
      max-width: calc(100vw - 24px);
      max-height: calc(100vh - 24px);
      overflow-y: auto;
      background: var(--bg-card);
      border: 1px solid var(--border-color);
      border-radius: var(--radius-lg, 12px);
      box-shadow: 0 18px 40px -10px rgba(15, 23, 42, 0.22), 0 4px 12px rgba(15, 23, 42, 0.08);
      padding: 9px 10px;
      user-select: none;
      animation: calFadeIn 130ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    @keyframes calFadeIn {
      from {
        opacity: 0;
        transform: translateY(-4px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }

    .cal-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4px;
      margin-bottom: 6px;
    }
    .cal-month-year {
      display: flex;
      align-items: center;
      gap: 2px;
    }
    .cal-select {
      border: 1px solid transparent;
      background: transparent;
      color: var(--text-main);
      font-size: 0.8rem;
      font-weight: 700;
      font-family: inherit;
      padding: 3px 4px;
      border-radius: var(--radius-sm, 6px);
      cursor: pointer;
      transition: background-color 0.15s ease, border-color 0.15s ease;
    }
    .cal-select:hover, .cal-select:focus {
      background: var(--bg-hover);
      outline: none;
    }
    .cal-nav-btns {
      display: flex;
      align-items: center;
      gap: 2px;
    }
    .cal-nav-btn {
      width: 24px;
      height: 24px;
      border: none;
      background: transparent;
      color: var(--text-muted);
      border-radius: var(--radius-sm, 6px);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      padding: 0;
      transition: background-color 0.15s ease, color 0.15s ease;
    }
    .cal-nav-btn:hover {
      background: var(--bg-hover);
      color: var(--text-main);
    }
    .cal-nav-btn .material-symbols-outlined {
      font-size: 16px;
    }

    .cal-weekdays {
      display: grid;
      grid-template-columns: repeat(7, 1fr);
      text-align: center;
      margin-bottom: 2px;
    }
    .cal-weekdays span {
      font-size: 0.68rem;
      font-weight: 700;
      color: var(--text-muted);
      padding: 2px 0;
    }

    .cal-grid {
      display: grid;
      grid-template-columns: repeat(7, 1fr);
      gap: 1px;
    }
    .cal-day {
      height: 26px;
      border: none;
      background: transparent;
      color: var(--text-main);
      font-size: 0.78rem;
      font-weight: 500;
      font-variant-numeric: tabular-nums;
      border-radius: var(--radius-sm, 6px);
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      transition: background-color 0.12s ease, color 0.12s ease;
    }
    .cal-day:hover {
      background: var(--bg-hover);
    }
    .cal-day.is-outside {
      color: var(--text-light);
      opacity: 0.55;
    }
    .cal-day.is-today:not(.is-selected) {
      border: 1px solid var(--primary);
      color: var(--primary);
      font-weight: 700;
    }
    .cal-day.is-selected {
      background: var(--primary);
      color: #ffffff;
      font-weight: 700;
    }

    .cal-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-top: 6px;
      padding-top: 6px;
      border-top: 1px solid var(--border-light);
    }
    .cal-footer-btn {
      border: none;
      background: transparent;
      font-size: 0.76rem;
      font-weight: 600;
      padding: 3px 8px;
      border-radius: var(--radius-sm, 6px);
      cursor: pointer;
      transition: background-color 0.15s ease;
    }
    .cal-clear-btn {
      color: var(--text-muted);
    }
    .cal-clear-btn:hover {
      background: var(--bg-hover);
      color: var(--text-main);
    }
    .cal-today-btn {
      color: var(--primary);
    }
    .cal-today-btn:hover {
      background: var(--primary-light);
    }
  `]
})
export class DateInputComponent implements ControlValueAccessor {
  private cdr = inject(ChangeDetectorRef);
  private hostRef = inject(ElementRef<HTMLElement>);

  @Input() placeholder = 'DD/MM/YYYY';
  @Input() required = false;
  @ViewChild('wrapRef') wrapRef?: ElementRef<HTMLElement>;
  @ViewChild('textInput') textInputRef?: ElementRef<HTMLInputElement>;

  isoValue = '';
  displayValue = '';
  disabled = false;

  isOpen = false;
  viewMonth = new Date().getMonth();
  viewYear = new Date().getFullYear();
  calendarCells: CalendarCell[] = [];
  popoverStyle: Record<string, string> = {};

  readonly weekdays = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  readonly monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  readonly yearOptions: number[] = Array.from({ length: 41 }, (_, i) => new Date().getFullYear() - 25 + i);

  private onChange: (val: string) => void = () => {};
  private onTouched: () => void = () => {};

  writeValue(value: string | null | undefined): void {
    const raw = (value ?? '').trim();
    const iso = this.normalizeToIso(raw);
    this.isoValue = iso;
    this.displayValue = iso ? this.isoToDisplay(iso) : '';
    if (this.isOpen) {
      this.syncCalendarViewToValue();
    }
    this.cdr.markForCheck();
  }

  registerOnChange(fn: (val: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled = isDisabled;
    if (isDisabled) this.isOpen = false;
    this.cdr.markForCheck();
  }

  onKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    const allowedNav = [
      'Backspace', 'Delete', 'Tab', 'Escape', 'Enter',
      'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'
    ];
    if (allowedNav.includes(event.key)) {
      if (event.key === 'ArrowDown' && !this.isOpen) {
        event.preventDefault();
        this.openCalendar();
      }
      return;
    }
    if (!/^[0-9]$/.test(event.key)) {
      event.preventDefault();
    }
  }

  onTextInput(event: Event): void {
    const inputEvent = event as InputEvent;
    const input = event.target as HTMLInputElement;
    const isDelete = (inputEvent.inputType || '').startsWith('deleteContent');

    const digits = input.value.replace(/\D/g, '').slice(0, 8);
    let formatted = '';

    if (digits.length === 0) {
      formatted = '';
    } else if (digits.length < 2) {
      formatted = digits;
    } else if (digits.length === 2) {
      formatted = isDelete ? digits : `${digits}/`;
    } else if (digits.length < 4) {
      formatted = `${digits.slice(0, 2)}/${digits.slice(2)}`;
    } else if (digits.length === 4) {
      formatted = isDelete
        ? `${digits.slice(0, 2)}/${digits.slice(2, 4)}`
        : `${digits.slice(0, 2)}/${digits.slice(2, 4)}/`;
    } else {
      formatted = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4, 8)}`;
    }

    if (input.value !== formatted) {
      input.value = formatted;
    }
    this.displayValue = formatted;

    if (!formatted) {
      this.isoValue = '';
      this.onChange('');
      return;
    }

    if (digits.length === 8) {
      const parsedIso = this.parseDisplayToIso(formatted);
      if (parsedIso) {
        this.isoValue = parsedIso;
        this.onChange(parsedIso);
        if (this.isOpen) {
          this.syncCalendarViewToValue();
        }
      }
    }
  }

  onBlur(): void {
    this.onTouched();
    if (!this.displayValue.trim()) {
      this.isoValue = '';
      this.displayValue = '';
      return;
    }
    const parsed = this.parseDisplayToIso(this.displayValue.trim());
    if (parsed) {
      this.isoValue = parsed;
      this.displayValue = this.isoToDisplay(parsed);
    } else {
      this.displayValue = this.isoValue ? this.isoToDisplay(this.isoValue) : '';
    }
    if (this.textInputRef?.nativeElement && this.textInputRef.nativeElement.value !== this.displayValue) {
      this.textInputRef.nativeElement.value = this.displayValue;
    }
    this.cdr.markForCheck();
  }

  toggleCalendar(event: Event): void {
    event.stopPropagation();
    if (this.disabled) return;
    if (this.isOpen) {
      this.isOpen = false;
    } else {
      this.openCalendar();
    }
    this.cdr.markForCheck();
  }

  openCalendar(): void {
    this.syncCalendarViewToValue();
    this.isOpen = true;
    this.updatePopoverPosition();
  }

  @HostListener('document:mousedown', ['$event'])
  onDocumentMouseDown(event: MouseEvent): void {
    if (this.isOpen && !this.hostRef.nativeElement.contains(event.target as Node)) {
      this.isOpen = false;
      this.cdr.markForCheck();
    }
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.isOpen) {
      this.isOpen = false;
      this.cdr.markForCheck();
    }
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    if (this.isOpen) {
      this.updatePopoverPosition();
    }
  }

  @HostListener('window:scroll')
  onWindowScroll(): void {
    if (this.isOpen) {
      this.updatePopoverPosition();
    }
  }

  shiftMonth(delta: number): void {
    let m = this.viewMonth + delta;
    let y = this.viewYear;
    if (m < 0) {
      m = 11;
      y -= 1;
    } else if (m > 11) {
      m = 0;
      y += 1;
    }
    this.viewMonth = m;
    this.viewYear = y;
    this.buildCalendarGrid();
  }

  onViewMonthChange(month: number): void {
    this.viewMonth = Number(month);
    this.buildCalendarGrid();
  }

  onViewYearChange(year: number): void {
    this.viewYear = Number(year);
    this.buildCalendarGrid();
  }

  selectDate(iso: string): void {
    this.isoValue = iso;
    this.displayValue = this.isoToDisplay(iso);
    this.onChange(iso);
    this.onTouched();
    this.isOpen = false;
    this.cdr.markForCheck();
  }

  selectToday(): void {
    const now = new Date();
    const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    this.selectDate(iso);
  }

  clearDate(): void {
    this.isoValue = '';
    this.displayValue = '';
    this.onChange('');
    this.onTouched();
    this.isOpen = false;
    this.cdr.markForCheck();
  }

  private updatePopoverPosition(): void {
    const wrap = this.wrapRef?.nativeElement;
    if (!wrap || typeof window === 'undefined') return;
    const rect = wrap.getBoundingClientRect();
    const popoverWidth = Math.min(Math.max(Math.round(rect.width), 236), 260, window.innerWidth - 24);
    const estimatedHeight = this.calendarCells.length > 35 ? 276 : 248;

    // Align directly under the date bar (clamped so it stays inside the viewport/modal)
    let left = rect.left;
    if (left + popoverWidth > window.innerWidth - 12) {
      left = rect.right - popoverWidth;
    }
    left = Math.max(12, Math.min(left, window.innerWidth - popoverWidth - 12));

    let top = rect.bottom + 5;
    if (top + estimatedHeight > window.innerHeight - 12) {
      const aboveTop = rect.top - estimatedHeight - 5;
      if (aboveTop >= 12) {
        top = aboveTop;
      } else {
        top = Math.max(12, window.innerHeight - estimatedHeight - 12);
      }
    }

    this.popoverStyle = {
      top: `${Math.round(top)}px`,
      left: `${Math.round(left)}px`,
      width: `${popoverWidth}px`
    };
  }

  private syncCalendarViewToValue(): void {
    if (this.isoValue) {
      const parts = this.isoValue.split('-').map(Number);
      if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1])) {
        this.viewYear = parts[0];
        this.viewMonth = parts[1] - 1;
        this.buildCalendarGrid();
        return;
      }
    }
    const now = new Date();
    this.viewYear = now.getFullYear();
    this.viewMonth = now.getMonth();
    this.buildCalendarGrid();
  }

  private buildCalendarGrid(): void {
    const today = new Date();
    const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    const firstDayOfWeek = new Date(this.viewYear, this.viewMonth, 1).getDay();
    const daysInMonth = new Date(this.viewYear, this.viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(this.viewYear, this.viewMonth, 0).getDate();

    const cells: CalendarCell[] = [];

    const prevMonth = this.viewMonth === 0 ? 11 : this.viewMonth - 1;
    const prevYear = this.viewMonth === 0 ? this.viewYear - 1 : this.viewYear;
    for (let i = firstDayOfWeek - 1; i >= 0; i--) {
      const day = daysInPrevMonth - i;
      const iso = `${prevYear}-${String(prevMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      cells.push({
        day,
        month: prevMonth,
        year: prevYear,
        iso,
        isCurrentMonth: false,
        isToday: iso === todayIso,
        isSelected: iso === this.isoValue
      });
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${this.viewYear}-${String(this.viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      cells.push({
        day,
        month: this.viewMonth,
        year: this.viewYear,
        iso,
        isCurrentMonth: true,
        isToday: iso === todayIso,
        isSelected: iso === this.isoValue
      });
    }

    const totalCells = firstDayOfWeek + daysInMonth > 35 ? 42 : 35;
    const nextMonth = this.viewMonth === 11 ? 0 : this.viewMonth + 1;
    const nextYear = this.viewMonth === 11 ? this.viewYear + 1 : this.viewYear;
    let nextDay = 1;
    while (cells.length < totalCells) {
      const iso = `${nextYear}-${String(nextMonth + 1).padStart(2, '0')}-${String(nextDay).padStart(2, '0')}`;
      cells.push({
        day: nextDay,
        month: nextMonth,
        year: nextYear,
        iso,
        isCurrentMonth: false,
        isToday: iso === todayIso,
        isSelected: iso === this.isoValue
      });
      nextDay++;
    }

    this.calendarCells = cells;
  }

  private normalizeToIso(val: string): string {
    if (!val) return '';
    const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(val);
    if (isoMatch) {
      return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
    }
    return this.parseDisplayToIso(val) || '';
  }

  private isoToDisplay(iso: string): string {
    const parts = iso.split('-');
    if (parts.length !== 3) return iso;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }

  private parseDisplayToIso(str: string): string | null {
    const match = /^(\d{2})[\/\-](\d{2})[\/\-](\d{4})$/.exec(str);
    if (!match) return null;
    const dd = Number(match[1]);
    const mm = Number(match[2]);
    const yyyy = Number(match[3]);
    if (mm < 1 || mm > 12 || dd < 1 || dd > 31 || yyyy < 1900 || yyyy > 2100) {
      return null;
    }
    const dt = new Date(yyyy, mm - 1, dd);
    if (dt.getFullYear() !== yyyy || dt.getMonth() !== mm - 1 || dt.getDate() !== dd) {
      return null;
    }
    return `${String(yyyy).padStart(4, '0')}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
  }
}
