import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { WorkspaceService } from '../../data-access/workspace.service';
import { WorkspaceMultiSelect } from './multi-select';

@Component({
  selector: 'app-can-add-select',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [WorkspaceMultiSelect],
  template: `<app-workspace-multi-select controlId="Can add" label="Roles" searchId="can-add-search"
    [options]="s.allRoleOptions()" [labels]="roleLabels()" [value]="s.wizard.values['Can add'] || []"
    (changed)="s.setField({ label: 'Can add' }, $event)" />`,
})
export class CanAddSelect {
  readonly s = inject(WorkspaceService);
  roleLabels() {
    return Object.fromEntries(this.s.allRoleOptions().map((role) => [role, this.s.labelRole(role)]));
  }
}