import { EventFieldsComponent } from '../event-fields/event-fields';
import { PermissionOptions } from '../../../components/permission-options/permission-options';
import { NgageButton, NgageNav, NgageChoice } from '../../../design-system/index';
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
    NgageNav,
    NgageChoice,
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
  async upload(field: unknown, event: Event) {
    await this.actions.upload(field, event);
  }
}
