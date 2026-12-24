import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  NgageAvatar,
  NgageButton,
  NgageChoice,
  NgageInput,
  NgageModal,
  NgageTag,
} from '../../../../shared/design-system';
import { WorkspaceService } from '../../../../shared/workspace/data-access/workspace.service';
import { RelatedAssignment } from '../../../../shared/workspace/models/review.models';

@Component({
  selector: 'app-disable-user',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [FormsModule, NgageAvatar, NgageButton, NgageChoice, NgageInput, NgageModal, NgageTag],
  templateUrl: './disable-user.html',
  styleUrl: './disable-user.css',
})
export class DisableUserDialog {
  readonly s = inject(WorkspaceService);
  readonly saving = signal(false);
  receiverId = '';
  reason = '';
  events = true;
  clients = true;
  addedUsers = true;

  get user() {
    return this.s.disableTarget;
  }
  get name(): string {
    return this.user?.values[0] || 'this user';
  }
  get initials(): string {
    return this.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join('');
  }
  get eventWork() {
    return this.s.disableAssignments.filter((item) => item.kind !== 'Client');
  }
  get clientWork() {
    return this.s.disableAssignments.filter((item) => item.kind === 'Client');
  }
  get usersAdded() {
    return this.s.usersCreatedBy(this.user);
  }
  get receivingUserName(): string {
    return this.receivers.find((user: any) => user.id === this.receiverId)?.values[0] || '';
  }
  get hasHandover() {
    return this.s.disableAssignments.length > 0 || this.usersAdded.length > 0;
  }
  get selectedAssignments() {
    return this.s.disableAssignments.filter((item) =>
      item.kind === 'Client' ? this.clients : this.events,
    );
  }
  get needsReceiver() {
    return this.selectedAssignments.length > 0 || (this.addedUsers && this.usersAdded.length > 0);
  }
  get receivers() {
    return this.s.disableReceivers(this.selectedAssignments, this.addedUsers);
  }
  titles(items: RelatedAssignment[]): string {
    return [...new Set(items.map((item) => item.title))].join(', ');
  }
  selectionChanged() {
    if (!this.receivers.some((user: any) => user.id === this.receiverId)) this.receiverId = '';
    this.s.error = '';
  }
  close() {
    if (!this.saving()) {
      this.s.disableTarget = null;
      this.s.error = '';
    }
  }
  submit() {
    if (this.saving()) return;
    if (this.needsReceiver && !this.receiverId) {
      this.s.error = 'Choose a receiving user for the selected work.';
      return;
    }
    this.saving.set(true);
    try {
      this.s.confirmDisable({
        receiverId: this.receiverId,
        assignmentIds: this.selectedAssignments.map((item) => item.id),
        transferAddedUsers: this.addedUsers,
        reason: this.reason,
      });
    } finally {
      this.saving.set(false);
    }
  }
}
