import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { NgageButton } from '../../../design-system';
import { WorkspaceService } from '../../data-access/workspace.service';
import { WORKSPACE_UI_ACTIONS } from '../../models/workspace-ui-actions';

@Component({
  selector: 'app-client-logo',
  standalone: true,
  imports: [NgageButton],
  template: `
    <div class="logo-layout">
      <div class="logo-preview">
        @if (preview && failedPreview !== preview) {
          <img [src]="preview" [alt]="clientName + ' logo preview'" (error)="failedPreview = preview" />
        } @else {
          <span>{{ preview ? 'Logo could not be displayed' : 'No logo uploaded' }}</span>
        }
      </div>
      <div class="logo-controls">
        <p>Personalize public contact registration with your client’s logo.</p>
        <p id="client-logo-hint" class="hint">Optional PNG, JPEG or WebP, up to 2 MB. The logo keeps its original proportions.</p>
        <input #fileInput id="Client logo" class="file-input" type="file" accept="image/png,image/jpeg,image/webp"
          aria-label="Upload client logo" aria-describedby="client-logo-hint" [disabled]="uploading" (change)="upload($event)" />
        <div class="logo-actions">
          <button ngageButton variant="border" type="button" [disabled]="uploading" (click)="fileInput.click()">{{ uploading ? 'Uploading…' : preview ? 'Replace logo' : 'Upload logo' }}</button>
          @if (preview || s.wizard.values['Client logo']) {
            <button ngageButton variant="ghost" type="button" [disabled]="uploading" (click)="remove(); fileInput.value = ''">Remove logo</button>
          }
        </div>
        <span class="hint filename" role="status">{{ s.wizard.values['Client logo'] || 'No file selected' }}</span>
      </div>
    </div>
  `,
  styles: `
    :host { display: block; min-width: 0; container-type: inline-size; }
    .logo-layout { display: grid; grid-template-columns: 180px minmax(0, 1fr); align-items: center; gap: 24px; padding: 20px; border: 1px solid var(--ngage-border-tertiary); border-radius: var(--ngage-radius-m); background: var(--ngage-background-primary); }
    .logo-preview { width: 100%; height: 144px; display: grid; place-items: center; padding: 16px; box-sizing: border-box; border: 1px dashed var(--ngage-border-tertiary); border-radius: var(--ngage-radius-s); background: var(--ngage-background-secondary); color: var(--ngage-content-secondary); text-align: center; }
    img { display: block; max-width: 100%; max-height: 110px; object-fit: contain; }
    .logo-controls { min-width: 0; }
    p { margin: 0 0 8px; }
    .hint { color: var(--ngage-content-secondary); font-size: 13px; line-height: 1.5; }
    .logo-actions { display: flex; flex-wrap: wrap; gap: 8px; margin: 16px 0 8px; }
    .filename { display: block; overflow-wrap: anywhere; }
    .file-input { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); overflow: hidden; }
    @container (max-width: 520px) { .logo-layout { grid-template-columns: minmax(0, 1fr); gap: 16px; } .logo-preview { max-width: 180px; } }
  `,
})
export class ClientLogoComponent {
  readonly s = inject(WorkspaceService);
  private readonly actions = inject(WORKSPACE_UI_ACTIONS);
  private readonly cdr = inject(ChangeDetectorRef);
  uploading = false;
  failedPreview = '';
  get preview(): string { return this.s.wizard.values['Client logo preview'] || ''; }
  get clientName(): string { return this.s.wizard.values['Client name'] || this.s.wizard.values['Client Name'] || 'Client'; }
  async upload(event: Event) {
    this.uploading = true;
    this.failedPreview = '';
    try { await this.actions.upload({ label: 'Client logo', kind: 'image' }, event); }
    finally { this.uploading = false; (event.target as HTMLInputElement).value = ''; this.cdr.markForCheck(); }
  }
  remove() {
    this.s.setField({ label: 'Client logo' }, '');
    this.s.wizard.values['Client logo preview'] = '';
    this.failedPreview = '';
  }
}

