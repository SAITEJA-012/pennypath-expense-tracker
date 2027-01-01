import { Component, forwardRef, Input, ViewChild, ElementRef, ChangeDetectionStrategy, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ControlValueAccessor, NG_VALUE_ACCESSOR, FormsModule } from '@angular/forms';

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
    <div class="date-input-wrap" [class.is-disabled]="disabled">
      <input
        type="text"
        class="form-input date-text-input"
        [value]="displayValue"
        [placeholder]="placeholder"
        [disabled]="disabled"
        [required]="required"
        inputmode="numeric"
        maxlength="10"
        autocomplete="off"
        (input)="onTextInput($event)"
        (blur)="onBlur()"
        aria-label="Date in DD/MM/YYYY format"
      />
      <button
        type="button"
        class="date-picker-btn"
        [disabled]="disabled"
        (click)="openNativePicker($event)"
        title="Choose date"
        aria-label="Open calendar"
      >
        <span class="material-symbols-outlined">calendar_today</span>
        <input
          #nativePicker
          type="date"
          class="native-date-overlay"
          [value]="isoValue"
          [disabled]="disabled"
          (change)="onNativeChange($event)"
          tabindex="-1"
          aria-hidden="true"
        />
      </button>
    </div>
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
      letter-spacing: 0.01em;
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
      overflow: hidden;
      transition: background-color 0.15s ease, color 0.15s ease;
    }
    .date-picker-btn:hover:not(:disabled) {
      background: var(--bg-hover);
      color: var(--text-main);
    }
    .date-picker-btn .material-symbols-outlined {
      font-size: 17px;
      pointer-events: none;
    }
    .native-date-overlay {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      opacity: 0;
      cursor: pointer;
      border: 0;
      padding: 0;
      margin: 0;
    }
    .date-input-wrap.is-disabled .date-picker-btn {
      opacity: 0.5;
      cursor: not-allowed;
    }
  `]
})
export class DateInputComponent implements ControlValueAccessor {
  private cdr = inject(ChangeDetectorRef);

  @Input() placeholder = 'DD/MM/YYYY';
  @Input() required = false;
  @ViewChild('nativePicker') nativePickerRef?: ElementRef<HTMLInputElement>;

  isoValue = '';
  displayValue = '';
  disabled = false;

  private onChange: (val: string) => void = () => {};
  private onTouched: () => void = () => {};

  writeValue(value: string | null | undefined): void {
    const raw = (value ?? '').trim();
    const iso = this.normalizeToIso(raw);
    this.isoValue = iso;
    this.displayValue = iso ? this.isoToDisplay(iso) : '';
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
    this.cdr.markForCheck();
  }

  onTextInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    let raw = input.value;

    // Auto-insert slashes when typing pure digits continuously (e.g. 05012027 -> 05/01/2027)
    const digitsOnly = raw.replace(/\D/g, '');
    if (/^\d+$/.test(raw.replace(/\//g, '')) && digitsOnly.length <= 8) {
      if (digitsOnly.length > 4) {
        raw = `${digitsOnly.slice(0, 2)}/${digitsOnly.slice(2, 4)}/${digitsOnly.slice(4, 8)}`;
      } else if (digitsOnly.length > 2) {
        raw = `${digitsOnly.slice(0, 2)}/${digitsOnly.slice(2)}`;
      }
      if (input.value !== raw) {
        input.value = raw;
      }
    }

    this.displayValue = raw;
    const trimmed = raw.trim();

    if (!trimmed) {
      this.isoValue = '';
      this.onChange('');
      return;
    }

    const parsedIso = this.parseDisplayToIso(trimmed);
    if (parsedIso) {
      this.isoValue = parsedIso;
      this.onChange(parsedIso);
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
    this.cdr.markForCheck();
  }

  openNativePicker(event: Event): void {
    const picker = this.nativePickerRef?.nativeElement as (HTMLInputElement & { showPicker?: () => void }) | undefined;
    if (!picker) return;
    try {
      if (typeof picker.showPicker === 'function') {
        event.preventDefault();
        picker.showPicker();
      }
    } catch {
      // Fallback relies on transparent <input type="date"> click directly inside the button
    }
  }

  onNativeChange(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.isoValue = val;
    this.displayValue = val ? this.isoToDisplay(val) : '';
    this.onChange(val);
    this.onTouched();
    this.cdr.markForCheck();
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
