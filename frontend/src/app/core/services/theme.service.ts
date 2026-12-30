import { Injectable, signal, effect } from '@angular/core';

export type ThemeMode = 'light' | 'dark';
export type PresetType = 'aura' | 'material' | 'lara' | 'nora';
export type SurfaceType = 'slate' | 'gray' | 'zinc' | 'neutral' | 'stone';

export interface PrimaryColorOption {
  key: string;
  name: string;
  hex: string;
  hover: string;
  light: string;
  border: string;
}

export const PRIMARY_COLORS: PrimaryColorOption[] = [
  { key: 'noir', name: 'Noir', hex: '#1e293b', hover: '#0f172a', light: '#f1f5f9', border: '#cbd5e1' },
  { key: 'emerald', name: 'Emerald', hex: '#10b981', hover: '#059669', light: '#ecfdf5', border: '#a7f3d0' },
  { key: 'green', name: 'Green', hex: '#22c55e', hover: '#16a34a', light: '#f0fdf4', border: '#bbf7d0' },
  { key: 'lime', name: 'Lime', hex: '#84cc16', hover: '#65a30d', light: '#f7fee7', border: '#d9f99d' },
  { key: 'orange', name: 'Orange', hex: '#f97316', hover: '#ea580c', light: '#fff7ed', border: '#fed7aa' },
  { key: 'amber', name: 'Amber', hex: '#f59e0b', hover: '#d97706', light: '#fffbeb', border: '#fde68a' },
  { key: 'yellow', name: 'Yellow', hex: '#eab308', hover: '#ca8a04', light: '#fefce8', border: '#fef08a' },
  { key: 'teal', name: 'Teal', hex: '#14b8a6', hover: '#0d9488', light: '#f0fdfa', border: '#99f6e4' },
  { key: 'cyan', name: 'Cyan', hex: '#06b6d4', hover: '#0891b2', light: '#ecfeff', border: '#a5f3fc' },
  { key: 'sky', name: 'Sky', hex: '#0284c7', hover: '#0369a1', light: '#f0f9ff', border: '#bae6fd' },
  { key: 'blue', name: 'Blue', hex: '#3b82f6', hover: '#2563eb', light: '#eff6ff', border: '#bfdbfe' },
  { key: 'indigo', name: 'Indigo', hex: '#6366f1', hover: '#4f46e5', light: '#eef2ff', border: '#c7d2fe' },
  { key: 'violet', name: 'Violet', hex: '#8b5cf6', hover: '#7c3aed', light: '#f5f3ff', border: '#ddd6fe' },
  { key: 'purple', name: 'Purple', hex: '#a855f7', hover: '#9333ea', light: '#faf5ff', border: '#e9d5ff' },
  { key: 'fuchsia', name: 'Fuchsia', hex: '#d946ef', hover: '#c026d3', light: '#fdf4ff', border: '#f5d0fe' },
  { key: 'pink', name: 'Pink', hex: '#ec4899', hover: '#db2777', light: '#fdf2f8', border: '#fbcfe8' },
  { key: 'rose', name: 'Rose', hex: '#f43f5e', hover: '#e11d48', light: '#fff1f2', border: '#fecdd3' },
];

export interface SurfaceColorOption {
  key: SurfaceType;
  name: string;
  sampleColor: string;
}

export const SURFACE_COLORS: SurfaceColorOption[] = [
  { key: 'slate', name: 'Slate', sampleColor: '#64748b' },
  { key: 'gray', name: 'Gray', sampleColor: '#6b7280' },
  { key: 'zinc', name: 'Zinc', sampleColor: '#71717a' },
  { key: 'neutral', name: 'Neutral', sampleColor: '#737373' },
  { key: 'stone', name: 'Stone', sampleColor: '#78716c' },
];

@Injectable({
  providedIn: 'root'
})
export class ThemeService {
  private readonly THEME_KEY = 'pennypath_theme';
  private readonly PRIMARY_KEY = 'pennypath_primary_color';
  private readonly SURFACE_KEY = 'pennypath_surface';
  private readonly PRESET_KEY = 'pennypath_preset';
  private readonly RIPPLE_KEY = 'pennypath_ripple';

  readonly currentTheme = signal<ThemeMode>(this.getInitialTheme());
  readonly primaryColor = signal<string>(this.getInitialPrimary());
  readonly surface = signal<SurfaceType>(this.getInitialSurface());
  readonly preset = signal<PresetType>(this.getInitialPreset());
  readonly ripple = signal<boolean>(this.getInitialRipple());
  readonly isConfiguratorOpen = signal<boolean>(false);

  constructor() {
    // React to any theme changes and apply to DOM
    effect(() => {
      const mode = this.currentTheme();
      const primary = this.primaryColor();
      const surf = this.surface();
      const pre = this.preset();
      const rip = this.ripple();

      this.applyAll(mode, primary, surf, pre, rip);
    });

    this.initGlobalRippleListener();
  }

  private getInitialTheme(): ThemeMode {
    if (typeof window !== 'undefined') {
      localStorage.setItem(this.THEME_KEY, 'light');
    }
    return 'light';
  }

  private getInitialPrimary(): string {
    const stored = localStorage.getItem(this.PRIMARY_KEY);
    return stored && PRIMARY_COLORS.some(c => c.key === stored) ? stored : 'emerald';
  }

  private getInitialSurface(): SurfaceType {
    const stored = localStorage.getItem(this.SURFACE_KEY) as SurfaceType | null;
    return stored && SURFACE_COLORS.some(s => s.key === stored) ? stored : 'slate';
  }

  private getInitialPreset(): PresetType {
    const stored = localStorage.getItem(this.PRESET_KEY) as PresetType | null;
    return stored && ['aura', 'material', 'lara', 'nora'].includes(stored) ? stored : 'aura';
  }

  private getInitialRipple(): boolean {
    const stored = localStorage.getItem(this.RIPPLE_KEY);
    return stored === null ? true : stored === 'true';
  }

  setTheme(_theme: ThemeMode) {
    this.currentTheme.set('light');
    localStorage.setItem(this.THEME_KEY, 'light');
  }

  toggleTheme() {
    this.setTheme('light');
  }

  setPrimaryColor(colorKey: string) {
    this.primaryColor.set(colorKey);
    localStorage.setItem(this.PRIMARY_KEY, colorKey);
  }

  setSurface(surfaceKey: SurfaceType) {
    this.surface.set(surfaceKey);
    localStorage.setItem(this.SURFACE_KEY, surfaceKey);
  }

  setPreset(presetKey: PresetType) {
    this.preset.set(presetKey);
    localStorage.setItem(this.PRESET_KEY, presetKey);
  }

  setRipple(enabled: boolean) {
    this.ripple.set(enabled);
    localStorage.setItem(this.RIPPLE_KEY, String(enabled));
  }

  toggleRipple() {
    this.setRipple(!this.ripple());
  }

  openConfigurator() {
    this.isConfiguratorOpen.set(true);
  }

  closeConfigurator() {
    this.isConfiguratorOpen.set(false);
  }

  toggleConfigurator() {
    this.isConfiguratorOpen.set(!this.isConfiguratorOpen());
  }

  private applyAll(mode: ThemeMode, primaryKey: string, surf: SurfaceType, pre: PresetType, rip: boolean) {
    if (typeof document === 'undefined') return;
    const doc = document.documentElement;

    // 1. Dark/Light Mode
    if (mode === 'dark') {
      doc.classList.add('dark');
      doc.setAttribute('data-theme', 'dark');
      document.body?.classList.add('dark');
    } else {
      doc.classList.remove('dark');
      doc.setAttribute('data-theme', 'light');
      document.body?.classList.remove('dark');
    }

    // 2. Preset
    doc.setAttribute('data-preset', pre);

    // 3. Surface
    doc.setAttribute('data-surface', surf);

    // 4. Ripple
    doc.setAttribute('data-ripple', rip ? 'true' : 'false');

    // 5. Primary Colors
    const primaryObj = PRIMARY_COLORS.find(c => c.key === primaryKey) || PRIMARY_COLORS[1]; // default emerald
    doc.style.setProperty('--primary', primaryObj.hex);
    doc.style.setProperty('--primary-hover', primaryObj.hover);
    doc.style.setProperty('--primary-light', mode === 'dark' ? `${primaryObj.hex}22` : primaryObj.light);
    doc.style.setProperty('--primary-border', mode === 'dark' ? `${primaryObj.hex}44` : primaryObj.border);
    doc.style.setProperty('--primary-ring', `${primaryObj.hex}40`);
  }

  private initGlobalRippleListener() {
    if (typeof window === 'undefined') return;

    window.addEventListener('click', (event: MouseEvent) => {
      if (!this.ripple()) return;

      const target = event.target as HTMLElement | null;
      if (!target) return;

      if (target.closest('.color-swatch-btn, .surface-swatch-btn')) return;

      const rippleEl = target.closest(
        'button, .btn, .btn-icon, .btn-icon-sm, .btn-icon-xs, .mode-pill-btn, .ch, .nav-item, .chip, .preset-pill-btn, .bottom-nav-item, .bottom-nav-add-btn, [pRipple]'
      ) as HTMLElement | null;

      if (!rippleEl) return;

      const rect = rippleEl.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const circle = document.createElement('span');
      const diameter = Math.max(rect.width, rect.height);
      const radius = diameter / 2;
      const isKeyboardClick = event.clientX === 0 && event.clientY === 0;
      const clickX = isKeyboardClick ? rect.width / 2 : event.clientX - rect.left;
      const clickY = isKeyboardClick ? rect.height / 2 : event.clientY - rect.top;

      circle.style.width = circle.style.height = `${diameter}px`;
      circle.style.left = `${clickX - radius}px`;
      circle.style.top = `${clickY - radius}px`;
      circle.classList.add('p-ink-ripple');

      // Ensure ripple container has relative positioning & temporary overflow clipping
      const prevPosition = window.getComputedStyle(rippleEl).position;
      if (prevPosition === 'static') {
        rippleEl.style.position = 'relative';
      }
      const prevInlineOverflow = rippleEl.style.overflow;
      rippleEl.style.overflow = 'hidden';

      const existing = rippleEl.querySelector('.p-ink-ripple');
      if (existing) existing.remove();

      rippleEl.appendChild(circle);

      setTimeout(() => {
        circle.remove();
        if (!rippleEl.querySelector('.p-ink-ripple')) {
          rippleEl.style.overflow = prevInlineOverflow;
        }
      }, 600);
    }, { passive: true });
  }
}
