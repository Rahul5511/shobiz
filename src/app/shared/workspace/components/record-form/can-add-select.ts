import { ChangeDetectionStrategy, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgageButton, NgageChoice, NgageIcon, NgageInput, NgagePopover } from '../../../design-system';
import { WorkspaceService } from '../../data-access/workspace.service';

@Component({
  selector: 'app-can-add-select',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [FormsModule, NgageButton, NgageChoice, NgageIcon, NgageInput, NgagePopover],
  template: `
    <button #trigger id="Can add" type="button" ngageButton variant="border" [trailingIcon]="true"
      aria-haspopup="dialog" [attr.aria-expanded]="open()"
      (click)="search.set(''); open.set(!open())">
      {{ s.wizard.values['Can add']?.length ? s.wizard.values['Can add'].length + (s.wizard.values['Can add'].length === 1 ? ' role selected' : ' roles selected') : 'Select roles' }}
    </button>
    @if (s.wizard.values['Can add']?.length) {
      <div class="selected-roles" aria-label="Selected roles">
        @for (role of s.wizard.values['Can add']; track role) {
          <span class="role-chip">
            <span>{{ s.labelRole(role) }}</span>
            <button type="button" class="remove-role" [attr.aria-label]="'Remove ' + s.labelRole(role)"
              (click)="removeRole(role)"><ngage-icon name="close" /></button>
          </span>
        }
      </div>
    }
    <ngage-popover [isOpen]="open()" [anchor]="triggerElement()?.nativeElement || null" heading="Can add"
      (dismissed)="open.set(false)">
      <label for="can-add-search">Search roles</label>
      <input id="can-add-search" ngageInput data-popover-focus type="search"
        [ngModel]="search()" (ngModelChange)="search.set($event)" />
      <div class="role-options">
        @for (role of filteredRoles(); track role) {
          <label>
            <input type="checkbox" ngageChoice="checkbox"
              [checked]="s.wizard.values['Can add']?.includes(role)"
              (change)="s.toggleCanAdd(role, $any($event.target).checked)" />
            {{ s.labelRole(role) }}
          </label>
        } @empty { <p role="status">No matching roles.</p> }
      </div>
    </ngage-popover>
  `,
  styles: `
    :host { display: block; min-width: 0; }
    button[ngageButton] { --ngage-button-width: 100%; min-width: 0; justify-content: space-between; text-align: left; }
    .selected-roles { display: flex; flex-wrap: wrap; gap: var(--ngage-space-2); margin-top: var(--ngage-space-2); }
    .role-chip { display: inline-flex; align-items: center; max-width: 100%; box-sizing: border-box; padding-left: var(--ngage-space-3); border: 1px solid var(--ngage-border-tertiary); border-radius: var(--ngage-radius-s); background: var(--ngage-background-hover); color: var(--ngage-content-primary); }
    .role-chip > span { min-width: 0; overflow-wrap: anywhere; font-size: var(--ngage-text-s-size); line-height: 1.5; }
    .remove-role { display: inline-flex; align-items: center; justify-content: center; flex: 0 0 44px; width: 44px; min-height: 44px; padding: 0; border: 0; border-radius: var(--ngage-radius-s); background: transparent; color: var(--ngage-content-secondary); cursor: pointer; }
    .remove-role ngage-icon { width: 16px; height: 16px; }
    .remove-role:hover { background: var(--ngage-background-primary); color: var(--ngage-content-primary); }
    .remove-role:focus-visible { outline: 2px solid var(--ngage-border-brand); outline-offset: 2px; }
    .role-options { max-height: 260px; overflow: auto; margin-top: 12px; }
    .role-options label { display: flex; align-items: center; gap: 8px; min-height: 40px; overflow-wrap: anywhere; }
  `,
})
export class CanAddSelect {
  readonly triggerElement = viewChild<unknown, ElementRef<HTMLButtonElement>>('trigger', { read: ElementRef });
  readonly s = inject(WorkspaceService);
  readonly open = signal(false);
  readonly search = signal('');
  removeRole(role: string) {
    this.s.toggleCanAdd(role, false);
    this.triggerElement()?.nativeElement.focus();
  }
  filteredRoles() {
    const query = this.search().trim().toLowerCase();
    return this.s.allRoleOptions().filter((role) => this.s.labelRole(role).toLowerCase().includes(query));
  }
}
