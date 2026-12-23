import { NgageAlert, NgageButton, NgageInput } from '../../../../shared/design-system/index';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DisableUserDialog } from '../../components/disable-user/disable-user';
import { Component, ChangeDetectionStrategy, inject, signal } from '@angular/core';
import { WorkspaceService } from '../../../../shared/workspace/data-access/workspace.service';
import { RecordListComponent } from '../../../../shared/workspace/components/record-list/record-list';
import { RecordFormComponent } from '../../../../shared/workspace/components/record-form/record-form';
import { RecordDetailComponent } from '../../../../shared/workspace/components/record-detail/record-detail';
@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-users-page',
  standalone: true,
  imports: [
    NgageAlert,
    NgageButton,
    NgageInput,
    RecordListComponent,
    RecordFormComponent,
    RecordDetailComponent,
    FormsModule,
    NgTemplateOutlet,
    DisableUserDialog,
  ],
  templateUrl: './users.html',
  styleUrl: './users.css',
})
export class UsersPage {
  readonly s = inject(WorkspaceService);
  private readonly dismissedTransfer = signal<typeof this.s.workTransferProgress>(null);

  get transferNotification() {
    const progress = this.s.workTransferProgress;
    return progress?.transferred && progress !== this.dismissedTransfer() ? progress : null;
  }

  dismissTransferNotification() {
    this.dismissedTransfer.set(this.s.workTransferProgress);
  }

  continueTransfer() {
    const progress = this.transferNotification;
    if (!progress?.remaining) return;
    const user = this.s.rows.Admin.find((row: { id: string }) => row.id === progress.userId);
    if (!user) {
      this.dismissTransferNotification();
      return;
    }
    this.dismissTransferNotification();
    this.s.beginDisable(user);
    if (this.s.disableTarget && this.s.disableAssignments.length) this.s.openWorkTransfer();
  }
}
