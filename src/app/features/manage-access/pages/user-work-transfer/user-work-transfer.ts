import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgageAlert, NgageButton, NgageInput, NgageTag } from '../../../../shared/design-system';
import { WorkspaceService } from '../../../../shared/workspace/data-access/workspace.service';
import { RelatedAssignment } from '../../../../shared/workspace/models/review.models';

@Component({
  selector: 'app-user-work-transfer-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [DecimalPipe, FormsModule, NgageAlert, NgageButton, NgageInput, NgageTag],
  templateUrl: './user-work-transfer.html',
  styleUrl: './user-work-transfer.css',
})
export class UserWorkTransferPage {
  readonly s = inject(WorkspaceService);
  readonly choices = signal<Record<string, string>>({});
  readonly saving = signal(false);
  get assignments() {
    return this.s.workTransferAssignments;
  }

  assignmentContext(item: RelatedAssignment): {
    event: string;
    client: string;
    dataCount: number | null;
  } {
    if (item.kind === 'Client')
      return { event: 'No event', client: item.client || item.title, dataCount: null };
    const record =
      item.entity === 'registrants'
        ? this.s.regs.find((row) => row.id === item.recordId)
        : this.s.rows[item.entity]?.find((row: any) => row.id === item.recordId);
    const eventName =
      item.kind === 'Event' && item.entity !== 'Assignment'
        ? item.title
        : String(record?.event || record?.details?.Event || '');
    const event = this.s.rows.Events.find((row: any) => row.values[0] === eventName);
    return {
      event: eventName || 'Event not specified',
      dataCount: eventName ? this.s.regs.filter((row) => row.event === eventName).length : null,
      client:
        item.client ||
        event?.details?.Client ||
        event?.values[1] ||
        record?.details?.Client ||
        'Client not specified',
    };
  }
  get selectedCount() {
    return this.s.workTransferAssignments.filter((item) => this.choices()[item.id]).length;
  }

  receiver(item: RelatedAssignment, id: string) {
    this.choices.update((value) => ({ ...value, [item.id]: id }));
    this.s.error = '';
  }
  assignmentType(item: RelatedAssignment): string {
    if (item.kind === 'Calling') return 'Calling work';
    if (item.entity === 'user-access') return `${item.kind} access`;
    if (item.entity === 'Assignment') return 'Manager assignment';
    return item.field === 'CS Managers'
      ? 'Client Servicing Manager'
      : item.field === 'Event Executives'
        ? 'Event Executive'
        : item.field;
  }
  save() {
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.s.transferSelectedWork(this.choices());
    } finally {
      this.saving.set(false);
    }
  }
}
