import {
  NgageAlert,
  NgageInput,
  NgageButton,
  NgageRevealFeedback,
} from '../../../design-system/index';
import { WORKSPACE_UI_ACTIONS } from '../../models/workspace-ui-actions';
import { FormsModule } from '@angular/forms';
import { Component, ChangeDetectionStrategy, inject } from '@angular/core';

import { WorkspaceService } from '../../data-access/workspace.service';
import { RecordCardComponent } from '../../../components/platform-admin/ui.components';

@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-workspace-record-list',
  standalone: true,
  imports: [
    NgageAlert,
    NgageInput,
    NgageButton,
    NgageRevealFeedback,
    RecordCardComponent,
    FormsModule,
  ],
  templateUrl: './record-list.html',
  styleUrl: './record-list.css',
})
export class RecordListComponent {
  s = inject(WorkspaceService);
  keys = Object.keys;
  Object = Object;
  isArray = Array.isArray;
  readonly actions = inject(WORKSPACE_UI_ACTIONS);
  get secondaryTasks() {
    return this.s.createTasks.filter(
      (task) =>
        this.s.key !== 'Events' || (task.key !== this.s.primaryTask && task.key !== 'Requirements'),
    );
  }
  get eventStatuses(): string[] {
    return [...new Set<string>(this.s.scopedEvents.map((row) => row.values[4]).filter(Boolean))];
  }
  clearEventFilters(table: RecordCardComponent) {
    this.s.eventClientFilter = '';
    this.s.eventStageFilter = '';
    table.clear();
  }
  async showQr(row: unknown) {
    await this.actions.showQr(row);
  }
}
