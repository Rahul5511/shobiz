import { Component, ElementRef, input, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgageButton, NgageInput } from '../../../design-system';

type Contact = Record<string, string>;
@Component({
  selector: 'app-secondary-contacts',
  standalone: true,
  host: { '[class.empty]': '!contacts().length && !draft' },
  imports: [FormsModule, NgageButton, NgageInput],
  template: `
    <div class="contact-grid">
      @for (contact of contacts(); track contact; let i = $index) {
        <article class="contact-card">
          <h4><span class="name-label">Name:</span> {{ contact['Name'] }}</h4>
          <dl>
            <div><dt>Designation</dt><dd>{{ contact['Designation'] || 'Not provided' }}</dd></div>
            <div><dt>Email</dt><dd>{{ contact['Email'] || 'Not provided' }}</dd></div>
            <div><dt>Phone</dt><dd>{{ contact['Phone 1'] }}</dd></div>
            @if (contact['Phone 2']) { <div><dt>Phone 2</dt><dd>{{ contact['Phone 2'] }}</dd></div> }
            <div><dt>Portal access</dt><dd>{{ contact['Give Portal Access'] }}</dd></div>
          </dl>
          <div class="actions">
            <button ngageButton variant="border" type="button" [disabled]="!!draft" (click)="edit(i)">Edit<span class="sr-only"> {{ contact['Name'] }}</span></button>
            <button class="remove-contact" [attr.aria-label]="'Remove ' + contact['Name']" ngageButton variant="border" type="button" [disabled]="!!draft" (click)="contacts().splice(i, 1)"><svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg><span class="sr-only">Remove {{ contact['Name'] }}</span></button>
          </div>
        </article>
      }
    </div>
    @if (draft; as person) {
      <section class="editor" #editor aria-label="Contact information">
        <h4>{{ editing === null ? 'Add contact' : 'Edit contact' }}</h4>
        <div class="fields">
          @for (field of fields; track field.key) {
            <label><span>{{ field.label }} @if (field.required) { <span aria-hidden="true">*</span> }</span>
              <input ngageInput [type]="field.type" [(ngModel)]="person[field.key]" [ngModelOptions]="{standalone: true}" [required]="field.required" />
            </label>
          }
          <label><span>Give Portal Access <span aria-hidden="true">*</span></span>
            <select ngageInput [(ngModel)]="person['Give Portal Access']" [ngModelOptions]="{standalone: true}" required>
              <option value="">Please select</option><option>Yes</option><option>No</option>
            </select>
          </label>
        </div>
        <div class="actions">
          <button ngageButton type="button" (click)="save()">Save</button>
          <button ngageButton variant="border" type="button" (click)="close()">Cancel</button>
        </div>
      </section>
    }
    <button #add ngageButton variant="border" type="button" [hidden]="!!draft" (click)="start()">Add Contact</button>
  `,
  styles: `
    :host { container-type: inline-size; display: grid; gap: 16px; min-width: 0; padding: 20px; border: 1px solid var(--ngage-border-tertiary); border-radius: var(--ngage-radius-m); background: var(--ngage-background-secondary); }
    .contact-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
    .contact-grid:empty { display: none; }
    .contact-card, .editor { padding: 20px; border: 1px solid var(--ngage-border-tertiary); border-radius: var(--ngage-radius-m); background: var(--ngage-background-primary); min-width: 0; }
    .contact-card { position: relative; }
    .contact-card h4 { padding-right: 32px; }
    h4 { margin: 0 0 16px; font-size: 16px; overflow-wrap: anywhere; }
    dl { margin: 0 0 16px; display: grid; gap: 10px; }
    dl div { display: grid; grid-template-columns: minmax(0, 88px) minmax(0, 1fr); gap: 8px; }
    dt { color: var(--ngage-content-secondary); }
    dd { margin: 0; overflow-wrap: anywhere; }
    .fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; margin-bottom: 20px; }
    label { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
    input, select { width: 100%; min-width: 0; box-sizing: border-box; }
    .actions { display: flex; flex-wrap: wrap; gap: 8px; }
        :host > button { order: -1; justify-self: end; }
    :host.empty { min-height: 160px; align-content: center; }
    :host.empty > button { justify-self: center; }
    .editor { border: 0; padding: 0; background: transparent; }
    .editor .actions { justify-content: flex-end; }
    .editor .actions button { min-width: 112px; }
    .name-label { font-weight: 400; color: var(--ngage-content-secondary); }
    .remove-contact { position: absolute; top: 8px; right: 8px; width: 36px; min-width: 36px; height: 36px; padding: 0; display: inline-flex; align-items: center; justify-content: center; }
    @media (max-width: 600px) { .fields { grid-template-columns: minmax(0, 1fr); } :host { padding: 16px; } }
    @container (max-width: 860px) { .contact-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    @container (max-width: 540px) { .contact-grid { grid-template-columns: minmax(0, 1fr); } }
    [hidden] { display: none !important; }
    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  `,
})
export class SecondaryContactsComponent {
  readonly contacts = input.required<Contact[]>();
  readonly editor = viewChild<ElementRef<HTMLElement>>('editor');
  readonly add = viewChild('add', { read: ElementRef<HTMLButtonElement> });
  draft: Contact | null = null;
  editing: number | null = null;
  readonly fields = [
    { key: 'Name', label: 'Name', type: 'text', required: true },
    { key: 'Email', label: 'Email', type: 'email', required: false },
    { key: 'Designation', label: 'Designation', type: 'text', required: false },
    { key: 'Phone 1', label: 'Phone 1', type: 'tel', required: true },
    { key: 'Phone 2', label: 'Phone 2', type: 'tel', required: false },
  ];
  start() {
    this.editing = null;
    this.draft = { Name: '', Email: '', Designation: '', 'Phone 1': '', 'Phone 2': '', 'Give Portal Access': '' };
    this.focusEditor();
  }
  edit(index: number) {
    this.editing = index;
    this.draft = { ...this.contacts()[index] };
    this.focusEditor();
  }
  private focusEditor() { setTimeout(() => this.editor()?.nativeElement.querySelector('input')?.focus()); }
  save() {
    const controls = this.editor()?.nativeElement.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select');
    for (const control of controls || []) { if (!control.reportValidity()) return; }
    if (!this.draft) return;
    if (!this.draft['Name'].trim() || !this.draft['Phone 1'].trim()) return;
    const saved = Object.fromEntries(Object.entries(this.draft).map(([key, value]) => [key, value.trim()]));
    if (this.editing === null) this.contacts().push(saved);
    else this.contacts()[this.editing] = saved;
    this.close();
  }
  close() { this.draft = null; this.editing = null; setTimeout(() => this.add()?.nativeElement.focus()); }
}






