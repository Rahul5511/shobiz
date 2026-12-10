import { NgageButton, NgageInput, NgageAlert } from '../../../../shared/design-system/index';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DisableUserDialog } from '../../components/disable-user/disable-user';
import {
  Component,
  ChangeDetectionStrategy,
  inject,
  OnInit,
  effect,
  afterEveryRender,
  ElementRef,
} from '@angular/core';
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
export class UsersPage implements OnInit {
  readonly s = inject(WorkspaceService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private lastSuccess = '';
  constructor() {
    effect((onCleanup) => {
      if (!this.s.userSuccess()) return;
      const timer = setTimeout(() => this.s.userSuccess.set(''), 6000);
      onCleanup(() => clearTimeout(timer));
    });
    afterEveryRender(() => {
      const message = this.s.userSuccess();
      if (message && message !== this.lastSuccess && this.s.view === 'list') {
        const title = this.host.nativeElement.querySelector<HTMLElement>('h1');
        title?.setAttribute('tabindex', '-1');
        title?.focus({ preventScroll: true });
        title?.scrollIntoView?.({ block: 'start', behavior: 'instant' });
      }
      this.lastSuccess = message;
    });
  }
  ngOnInit() {
    void this.s.loadApiUsers();
  }
}
