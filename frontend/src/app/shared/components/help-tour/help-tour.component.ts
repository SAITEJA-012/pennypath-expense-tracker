import { Component, OnDestroy, effect, inject, signal, ChangeDetectionStrategy } from '@angular/core';

import { HelpTourService, TourStep } from '../../../core/services/help-tour.service';

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
  visible: boolean;
}

@Component({
  selector: 'app-help-tour',
  standalone: true,
  imports: [],
  templateUrl: './help-tour.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./help-tour.component.css']
})
export class HelpTourComponent implements OnDestroy {
  readonly tourService = inject(HelpTourService);

  readonly spotlight = signal<SpotlightRect>({ top: 0, left: 0, width: 0, height: 0, visible: false });
  readonly cardTop = signal<number>(96);
  readonly cardLeft = signal<number>(24);

  private resizeHandler = () => this.measureCurrentTarget();
  private measureTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      const active = this.tourService.isTourActive();
      const idx = this.tourService.currentStepIndex();
      if (active) {
        if (typeof window !== 'undefined') {
          window.addEventListener('resize', this.resizeHandler);
          window.addEventListener('scroll', this.resizeHandler, true);
        }
        this.scheduleMeasure(idx);
      } else {
        this.cleanupListeners();
      }
    });
  }

  ngOnDestroy() {
    this.cleanupListeners();
  }

  private cleanupListeners() {
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', this.resizeHandler);
      window.removeEventListener('scroll', this.resizeHandler, true);
    }
    if (this.measureTimer) {
      clearTimeout(this.measureTimer);
      this.measureTimer = null;
    }
  }

  private scheduleMeasure(_idx: number) {
    if (this.measureTimer) clearTimeout(this.measureTimer);
    this.measureTimer = setTimeout(() => this.measureCurrentTarget(), 80);
  }

  get currentStep(): TourStep {
    return this.tourService.steps[this.tourService.currentStepIndex()];
  }

  private findVisibleElement(selector: string, fallback?: string): HTMLElement | null {
    if (typeof document === 'undefined' || typeof window === 'undefined') return null;
    const isVisible = (el: HTMLElement | null) => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.right > 4 && r.left < window.innerWidth - 4;
    };
    const primary = document.querySelector(selector) as HTMLElement | null;
    if (isVisible(primary)) return primary;
    if (fallback) {
      const fb = document.querySelector(fallback) as HTMLElement | null;
      if (isVisible(fb)) return fb;
    }
    return null;
  }

  measureCurrentTarget() {
    if (!this.tourService.isTourActive() || typeof window === 'undefined') return;
    const step = this.currentStep;
    const el = this.findVisibleElement(step.selector, step.fallbackSelector);

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cardWidth = Math.min(360, vw - 24);
    const cardHeight = vw <= 480 ? 290 : 250;

    if (!el) {
      this.spotlight.set({ top: 0, left: 0, width: 0, height: 0, visible: false });
      this.cardLeft.set(Math.max(12, Math.round((vw - cardWidth) / 2)));
      this.cardTop.set(Math.max(16, Math.min(vh - cardHeight - 16, Math.round((vh - cardHeight) / 2))));
      return;
    }

    const r = el.getBoundingClientRect();
    const pad = 6;
    const rectTop = Math.max(4, r.top - pad);
    const rectLeft = Math.max(4, r.left - pad);
    const rectWidth = Math.min(vw - rectLeft - 4, r.width + pad * 2);
    const rectHeight = Math.min(vh - rectTop - 4, r.height + pad * 2);

    this.spotlight.set({
      top: rectTop,
      left: rectLeft,
      width: rectWidth,
      height: rectHeight,
      visible: true
    });

    // Place card near target cleanly inside viewport
    let top = rectTop + rectHeight + 14;
    let left = rectLeft;

    // For tall sidebar on left, place card to the right of sidebar
    if (rectHeight > vh * 0.55 && rectLeft < 100 && vw >= 768) {
      left = Math.min(vw - cardWidth - 16, rectLeft + rectWidth + 16);
      top = Math.max(80, Math.min(vh - cardHeight - 20, rectTop + 40));
    } else {
      if (top + cardHeight > vh - 16) {
        const aboveTop = rectTop - cardHeight - 14;
        top = aboveTop >= 12 ? aboveTop : Math.max(16, vh - cardHeight - 16);
      }
      if (left + cardWidth > vw - 12) {
        left = Math.max(12, vw - cardWidth - 12);
      }
      if (left < 12) left = 12;
    }

    top = Math.max(12, Math.min(vh - cardHeight - 12, top));
    this.cardTop.set(Math.round(top));
    this.cardLeft.set(Math.round(left));
  }
}
