import {
  Component,
  ElementRef,
  HostListener,
  Input,
  forwardRef,
  inject,
  ChangeDetectionStrategy
} from '@angular/core';

import { ControlValueAccessor, FormsModule, NG_VALUE_ACCESSOR } from '@angular/forms';
import { CurrencyOption, TOP_20_CURRENCIES } from '../../../core/constants/currencies';

@Component({
  selector: 'app-currency-select',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './currency-select.component.html',
  styleUrls: ['./currency-select.component.css'],
  changeDetection: ChangeDetectionStrategy.Eager,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => CurrencySelectComponent),
      multi: true
    }
  ]
})
export class CurrencySelectComponent implements ControlValueAccessor {
  private elementRef = inject(ElementRef);

  @Input() placeholder = 'Select currency';

  currencies: CurrencyOption[] = TOP_20_CURRENCIES;
  selectedCode = 'INR';
  isOpen = false;
  searchQuery = '';
  isDisabled = false;

  private onChange: (value: string) => void = () => {};
  private onTouched: () => void = () => {};

  get selectedCurrency(): CurrencyOption | undefined {
    return this.currencies.find(c => c.code === this.selectedCode) || this.currencies[0];
  }

  get filteredCurrencies(): CurrencyOption[] {
    const q = this.searchQuery.trim().toLowerCase();
    if (!q) {
      return this.currencies;
    }
    return this.currencies.filter(c =>
      c.code.toLowerCase().includes(q) ||
      c.name.toLowerCase().includes(q) ||
      c.country.toLowerCase().includes(q) ||
      c.symbol.toLowerCase().includes(q)
    );
  }

  writeValue(value: string): void {
    if (value) {
      this.selectedCode = value;
    }
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState?(isDisabled: boolean): void {
    this.isDisabled = isDisabled;
  }

  toggleDropdown(event: MouseEvent): void {
    event.stopPropagation();
    if (this.isDisabled) return;
    this.isOpen = !this.isOpen;
    if (this.isOpen) {
      this.searchQuery = '';
      setTimeout(() => {
        const input = this.elementRef.nativeElement.querySelector('.lov-search-input') as HTMLInputElement;
        if (input) input.focus();
      }, 50);
    }
  }

  selectCurrency(currency: CurrencyOption, event: MouseEvent): void {
    event.stopPropagation();
    this.selectedCode = currency.code;
    this.onChange(currency.code);
    this.onTouched();
    this.isOpen = false;
    this.searchQuery = '';
  }

  clearSearch(event: MouseEvent): void {
    event.stopPropagation();
    this.searchQuery = '';
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.elementRef.nativeElement.contains(event.target)) {
      this.isOpen = false;
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.isOpen = false;
  }
}
