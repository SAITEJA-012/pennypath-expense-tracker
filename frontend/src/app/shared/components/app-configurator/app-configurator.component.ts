import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  ThemeService,
  PRIMARY_COLORS,
  SURFACE_COLORS,
  PresetType,
  SurfaceType,
  PrimaryColorOption,
  SurfaceColorOption
} from '../../../core/services/theme.service';

@Component({
  selector: 'app-configurator',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './app-configurator.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./app-configurator.component.css']
})
export class AppConfiguratorComponent {
  readonly themeService = inject(ThemeService);

  readonly primaryColors = PRIMARY_COLORS;
  readonly surfaceColors = SURFACE_COLORS;
  readonly presets: PresetType[] = ['aura', 'material', 'lara', 'nora'];

  selectPrimary(color: PrimaryColorOption) {
    this.themeService.setPrimaryColor(color.key);
  }

  selectSurface(surface: SurfaceColorOption) {
    this.themeService.setSurface(surface.key);
  }

  selectPreset(preset: PresetType) {
    this.themeService.setPreset(preset);
  }

  toggleRipple() {
    this.themeService.toggleRipple();
  }

  close() {
    this.themeService.closeConfigurator();
  }
}
