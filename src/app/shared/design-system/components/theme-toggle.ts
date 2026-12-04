import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/** Presentation only; the application owns and persists the active theme. */
@Component({
  selector: 'ngage-theme-toggle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './theme-toggle.html',
  styleUrl: './theme-toggle.css',
})
export class NgageThemeToggle {
  readonly dark = input(false);
  readonly disabled = input(false);
  readonly darkChange = output<boolean>();
}
