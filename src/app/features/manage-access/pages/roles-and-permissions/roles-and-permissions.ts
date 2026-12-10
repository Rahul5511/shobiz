import { NgageButton, NgageAlert } from '../../../../shared/design-system';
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
  selector: 'app-roles-and-permissions-page',
  standalone: true,
  imports: [
    NgageAlert,
    NgageButton,
    RecordListComponent,
    RecordFormComponent,
    RecordDetailComponent,
  ],
  templateUrl: './roles-and-permissions.html',
  styleUrl: './roles-and-permissions.css',
})
export class RolesAndPermissionsPage implements OnInit {
  readonly s = inject(WorkspaceService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private lastSuccess = '';
  constructor() {
    effect((onCleanup) => {
      if (!this.s.roleSaveSuccess()) return;
      const timer = setTimeout(() => this.s.roleSaveSuccess.set(''), 6000);
      onCleanup(() => clearTimeout(timer));
    });
    afterEveryRender(() => {
      const success = this.s.roleSaveSuccess();
      if (success && success !== this.lastSuccess && this.s.view === 'list') {
        const heading = this.host.nativeElement.querySelector<HTMLElement>('h1');
        heading?.setAttribute('tabindex', '-1');
        heading?.focus({ preventScroll: true });
        this.host.nativeElement.scrollIntoView?.({ block: 'start', behavior: 'instant' });
      }
      this.lastSuccess = success;
    });
  }
  ngOnInit() {
    void this.s.loadApiRoles();
  }
}
