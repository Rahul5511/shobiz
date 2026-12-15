import { ChangeDetectionStrategy, Component, ElementRef, input, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgageButton, NgageChoice, NgageIcon, NgageInput, NgagePopover } from '../../../design-system';

@Component({
  selector: 'app-workspace-multi-select',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NgageButton, NgageChoice, NgageIcon, NgageInput, NgagePopover],
  template: `
    <button #trigger [id]="controlId()" type="button" ngageButton variant="border" [trailingIcon]="true"
      [disabled]="disabled()" [attr.aria-label]="label()" aria-haspopup="dialog" [attr.aria-expanded]="open()"
      [attr.aria-invalid]="invalid() ? 'true' : null" [attr.aria-describedby]="errorId() || null"
      (click)="search.set(''); open.set(!open())">
      {{ value().length ? value().length + ' selected' : 'Select ' + label().toLowerCase() }}
    </button>
    @if (value().length) {
      <div class="selected-roles" [attr.aria-label]="'Selected ' + label().toLowerCase()">
        @for (item of visibleChips(); track item) {
          <span class="role-chip"><span>{{ displayLabel(item) }}</span>
            <button type="button" class="remove-role" [disabled]="disabled()"
              [attr.aria-label]="'Remove ' + displayLabel(item)" (click)="remove(item)">
              <ngage-icon name="close" />
            </button>
          </span>
        }
        @if (!showAll() && value().length > chipLimit()) {
          <button type="button" ngageButton variant="ghost" (click)="showAll.set(true)">+{{ value().length - chipLimit() }} more</button>
        }
        @if (showAll() && value().length > chipLimit()) {
          <button type="button" ngageButton variant="ghost" (click)="showAll.set(false)">Show less</button>
        }
      </div>
    }
    <ngage-popover [compact]="true" [isOpen]="open() && !disabled()" [anchor]="triggerElement()?.nativeElement || null"
      [heading]="label()" (dismissed)="open.set(false)">
      <label class="search-label" [for]="searchId() || controlId() + '-search'">Search {{ label().toLowerCase() }}</label>
      <input [id]="searchId() || controlId() + '-search'" ngageInput data-popover-focus type="search"
        [placeholder]="'Search ' + label().toLowerCase() + '…'"
        [ngModel]="search()" (ngModelChange)="search.set($event)" />
      @if (allowSelectAll()) {
        <button type="button" class="bulk-action" ngageButton variant="ghost" [disabled]="!filteredOptions().length"
          (click)="selectMatching()">Select all matching</button>
      }
      <div class="role-options">
        @for (item of filteredOptions(); track item) {
          <label [class.selected]="value().includes(item)">
            <input type="checkbox" ngageChoice="checkbox" [checked]="value().includes(item)"
              (change)="toggle(item, $any($event.target).checked)" />
            <span>{{ displayLabel(item) }}</span>
          </label>
        } @empty { <p role="status">{{ options().length ? 'No matching options.' : 'No options available.' }}</p> }
      </div>
      <footer><span role="status">{{ value().length }} selected</span>
        <button type="button" ngageButton variant="ghost" [disabled]="!value().length"
          (click)="changed.emit([])">Clear selection</button>
      </footer>
    </ngage-popover>
  `,
  styles: `
    :host { display: block; min-width: 0; }
    .search-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    input[type=search].ngage-control { min-height: 38px; padding: 8px 10px; font-size: 13px; }
    .bulk-action, footer button { --ngage-button-min-height: 32px; --ngage-button-padding: 4px 8px; font-size: 12px; }
    button[aria-haspopup] { --ngage-button-width: 100%; min-width: 0; justify-content: space-between; text-align: left; }
    .selected-roles { display: flex; flex-wrap: wrap; gap: var(--ngage-space-2); margin-top: var(--ngage-space-2); }
    .role-chip { display: inline-flex; align-items: center; max-width: 100%; box-sizing: border-box; padding-left: var(--ngage-space-3); border: 1px solid var(--ngage-border-tertiary); border-radius: var(--ngage-radius-s); background: var(--ngage-background-hover); color: var(--ngage-content-primary); }
    .role-chip > span, .role-options span { min-width: 0; overflow-wrap: anywhere; }
    .role-chip > span { font-size: var(--ngage-text-s-size); line-height: 1.5; }
    .remove-role { display: inline-flex; align-items: center; justify-content: center; flex: 0 0 44px; width: 44px; min-height: 44px; padding: 0; border: 0; border-radius: var(--ngage-radius-s); background: transparent; color: var(--ngage-content-secondary); cursor: pointer; }
    .remove-role ngage-icon { width: 16px; height: 16px; }
    .remove-role:hover { background: var(--ngage-background-primary); color: var(--ngage-content-primary); }
    .remove-role:focus-visible { outline: 2px solid var(--ngage-border-brand); outline-offset: 2px; }
    .remove-role:disabled { cursor: default; opacity: .5; }
    .role-options { max-height: 220px; overflow: auto; margin-top: 8px; }
    .role-options label { display: flex; align-items: center; gap: 8px; min-height: 40px; box-sizing: border-box; padding: 6px 8px; font-size: 13px; border-radius: var(--ngage-radius-s); cursor: pointer; }
    .role-options label.selected { background: var(--ngage-background-hover); font-weight: 600; }
    footer { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; border-top: 1px solid var(--ngage-border-tertiary); margin-top: 8px; padding-top: 8px; font-size: 12px; color: var(--ngage-content-secondary); }
  `,
})
export class WorkspaceMultiSelect {
  readonly controlId = input.required<string>();
  readonly label = input.required<string>();
  readonly options = input<string[]>([]);
  readonly value = input<string[]>([]);
  readonly labels = input<Record<string, string>>({});
  readonly disabled = input(false);
  readonly invalid = input(false);
  readonly errorId = input('');
  readonly searchId = input('');
  readonly allowSelectAll = input(false);
  readonly chipLimit = input(2);
  readonly changed = output<string[]>();
  readonly open = signal(false);
  readonly search = signal('');
  readonly showAll = signal(false);
  readonly triggerElement = viewChild<unknown, ElementRef<HTMLButtonElement>>('trigger', { read: ElementRef });
  displayLabel(item: string) { return this.labels()[item] || item; }
  visibleChips() { return this.showAll() ? this.value() : this.value().slice(0, this.chipLimit()); }
  filteredOptions() {
    const query = this.search().trim().toLowerCase();
    return this.options().filter((item) => this.displayLabel(item).toLowerCase().includes(query))
      .sort((a, b) => Number(this.value().includes(b)) - Number(this.value().includes(a)));
  }
  toggle(item: string, selected: boolean) {
    this.changed.emit(selected ? [...new Set([...this.value(), item])] : this.value().filter((value) => value !== item));
  }
  remove(item: string) {
    this.toggle(item, false);
    this.triggerElement()?.nativeElement.focus();
  }
  selectMatching() { this.changed.emit([...new Set([...this.value(), ...this.filteredOptions()])]); }
}
