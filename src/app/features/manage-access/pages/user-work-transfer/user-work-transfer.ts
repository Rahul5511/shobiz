import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  signal,
  viewChildren,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgageAlert, NgageButton, NgageInput, NgageTag } from '../../../../shared/design-system';
import { WorkspaceService } from '../../../../shared/workspace/data-access/workspace.service';
import { RelatedAssignment } from '../../../../shared/workspace/models/review.models';

@Component({
  selector: 'app-user-work-transfer-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [FormsModule, NgageAlert, NgageButton, NgageInput, NgageTag],
  templateUrl: './user-work-transfer.html',
  styleUrl: './user-work-transfer.css',
})
export class UserWorkTransferPage {
  readonly s = inject(WorkspaceService);
  readonly tab = signal<'clients' | 'events'>('clients');
  readonly choices = signal<Record<string, string>>({});
  readonly saving = signal(false);
  readonly tabs = viewChildren<unknown, ElementRef<HTMLButtonElement>>('workTab', {
    read: ElementRef,
  });

  get clients() {
    return this.s.workTransferAssignments.filter((item) => item.kind === 'Client');
  }
  get events() {
    return this.s.workTransferAssignments.filter((item) => item.kind !== 'Client');
  }
  get assignments() {
    return this.tab() === 'clients' ? this.clients : this.events;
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
  onTabKey(event: KeyboardEvent) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next =
      event.key === 'Home' ? 0 : event.key === 'End' ? 1 : this.tab() === 'clients' ? 1 : 0;
    this.tab.set(next === 0 ? 'clients' : 'events');
    this.tabs()[next]?.nativeElement.focus();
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
