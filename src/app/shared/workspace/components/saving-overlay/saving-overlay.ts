import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { NgageModal } from '../../../design-system';

/** The native modal makes the entire workspace inert while a save is pending. */
@Component({
  selector: 'app-saving-overlay',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgageModal],
  template: `
    <dialog ngageModal [isOpen]="isOpen()" [dismissible]="false"
      [heading]="heading()" class="saving-dialog" tabindex="-1"
      (keydown.tab)="$event.preventDefault()" (keydown.shift.tab)="$event.preventDefault()">
      <div role="status" aria-live="polite" class="saving-status">
        <span class="saving-spinner" aria-hidden="true"></span>
        <p>Please wait while we save your changes.</p>
      </div>
    </dialog>
  `,
  styleUrl: './saving-overlay.css',
})
export class SavingOverlayComponent {
  readonly isOpen = input(false);
  readonly heading = input('Saving changes');
}
