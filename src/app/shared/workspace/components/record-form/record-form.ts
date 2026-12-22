import { ClientLogoComponent } from './client-logo';
import { SecondaryContactsComponent } from './secondary-contacts';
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
import {
  Component,
  ChangeDetectionStrategy,
  inject,
  afterNextRender,
  Injector,
  ElementRef,
} from '@angular/core';
import { CanAddSelect } from './can-add-select';
import { WorkspaceMultiSelect } from './multi-select';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { WorkspaceService } from '../../data-access/workspace.service';
import { IconComponent } from '../../../components/platform-admin/ui.components';
import { RecordReviewComponent } from '../record-review/record-review';
import { RoleScopesComponent } from '../role-scopes/role-scopes';
import { ModuleScope } from '../../../../core/permissions/role-scopes';

@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-workspace-record-form',
  standalone: true,
  imports: [
    ClientLogoComponent,
    SecondaryContactsComponent,
    CanAddSelect,
    WorkspaceMultiSelect,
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
    PermissionOptions,
  ],
  templateUrl: './record-form.html',
  styleUrls: ['./record-form.css', './registration-form.css', './assignment-form.css'],
})
export class RecordFormComponent {
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  reviewCanAdd() {
    this.s.reviewCanAdd();
    this.s.wizard.canAddWarningPending = false;
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>('[id="Can add"]')?.focus(),
      { injector: this.injector },
    );
  }
  s = inject(WorkspaceService);
  keys = Object.keys;
  Object = Object;
  isArray = Array.isArray;
  readonly actions = inject(WORKSPACE_UI_ACTIONS);
  multiSelectLabels(field: { label: string }) {
    return Object.fromEntries(
      this.s.options(field).map((option: string) => [option, this.s.optionLabel(field, option)]),
    );
  }
  setModuleScope(module: string, scope: ModuleScope) {
    if (!['All', 'Assigned', 'Own'].includes(scope)) return;
    this.s.setField(
      { label: 'Module scopes' },
      { ...this.s.wizard.values['Module scopes'], [module]: scope },
    );
  }
  invalidModuleScope(module: string) {
    return (
      !!this.s.error &&
      this.s.invalidField === 'Module scopes' &&
      !['All', 'Assigned', 'Own'].includes(this.s.wizard.values['Module scopes']?.[module])
    );
  }
  attachmentInputReset(id: string) {
    const input = this.host.nativeElement.querySelector<HTMLInputElement>('[id="' + id + '"]');
    if (input) input.value = '';
  }
  async upload(field: unknown, event: Event) {
    await this.actions.upload(field, event);
  }
}


