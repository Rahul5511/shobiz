import { EventFieldsComponent } from '../event-fields/event-fields';
import { PermissionOptions } from '../../../components/permission-options/permission-options';
import {
  NgageButton,
  NgageNav,
  NgageChoice,
  NgageInput,
  NgageRevealFeedback,
  NgageFieldError,
} from '../../../design-system/index';
import { WORKSPACE_UI_ACTIONS } from '../../models/workspace-ui-actions';
import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { WorkspaceService } from '../../data-access/workspace.service';
import {
  DataTableComponent,
  IconComponent,
} from '../../../components/platform-admin/ui.components';
import { RecordReviewComponent } from '../record-review/record-review';
import { RoleScopesComponent } from '../role-scopes/role-scopes';

@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-workspace-record-form',
  standalone: true,
  imports: [
    EventFieldsComponent,
    NgageButton,
    NgageRevealFeedback,
    NgageFieldError,
    NgageNav,
    NgageChoice,
    NgageInput,
    CommonModule,
    FormsModule,
    IconComponent,
    RecordReviewComponent,
    RoleScopesComponent,
    DataTableComponent,
    PermissionOptions,
  ],
  templateUrl: './record-form.html',
  styleUrl: './record-form.css',
})
export class RecordFormComponent {
  s = inject(WorkspaceService);
  keys = Object.keys;
  Object = Object;
  isArray = Array.isArray;
  readonly actions = inject(WORKSPACE_UI_ACTIONS);
  toggleTargetAudience(option: string, checked: boolean) {
    const selected: string[] = this.s.wizard.values['Target Audience'] || [];
    this.s.setField(
      { label: 'Target Audience', multi: true },
      checked ? [...new Set([...selected, option])] : selected.filter((value) => value !== option),
    );
  }
  async upload(field: unknown, event: Event) {
    await this.actions.upload(field, event);
  }
}
