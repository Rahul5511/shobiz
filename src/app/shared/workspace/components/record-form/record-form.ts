import { EventFieldsComponent } from '../event-fields/event-fields';
import { PermissionOptions } from '../../../components/permission-options/permission-options';
import {
  NgageIcon,
  NgageTag,
  NgagePopover,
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
  afterEveryRender,
  ElementRef,
} from '@angular/core';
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
    NgageIcon,
    NgageTag,
    NgagePopover,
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
  styleUrls: ['./record-form.css', './role-access.css'],
})
export class RecordFormComponent {
  s = inject(WorkspaceService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private lastRoleWizard: unknown;
  private lastRoleStep = -1;
  constructor() {
    afterEveryRender(() => {
      if (this.focusCanAdd) {
        this.host.nativeElement.querySelector<HTMLElement>('#can-add-trigger')?.focus();
        this.focusCanAdd = false;
        this.lastRoleStep = this.s.wizard.step;
      }
      const wizard = this.s.wizard;
      if (
        this.s.view !== 'form' ||
        !['RoleBuilder', 'Admin', 'UserRoleGrant'].includes(wizard?.key)
      ) {
        this.lastRoleWizard = undefined;
        this.lastRoleStep = -1;
        return;
      }
      if (wizard === this.lastRoleWizard && wizard.step === this.lastRoleStep) return;
      this.lastRoleWizard = wizard;
      this.lastRoleStep = wizard.step;
      this.host.nativeElement
        .querySelector<HTMLElement>('[data-step-heading]')
        ?.focus({ preventScroll: true });
      this.host.nativeElement
        .querySelector<HTMLElement>('.page-title')
        ?.scrollIntoView?.({ block: 'start', behavior: 'instant' });
    });
  }

  audienceOpen = false;
  assignmentOpen: string | null = null;
  assignmentSearch = '';
  openAssignment(label: string) {
    this.assignmentSearch = '';
    this.assignmentOpen = this.assignmentOpen === label ? null : label;
  }
  filteredAssignmentOptions(field: any): string[] {
    const search = this.assignmentSearch.trim().toLowerCase();
    return this.s.options(field).filter((option: string) =>
      this.s.optionLabel(field, option).toLowerCase().includes(search),
    );
  }
  canClearAssignment(field: any): boolean {
    return !this.s.locked(field) && (this.s.wizard.values[field.label] || []).some(
      (option: string) => field.label !== 'Roles' || !this.s.userRoleLocked(option),
    );
  }
  clearAssignment(field: any) {
    for (const option of [...(this.s.wizard.values[field.label] || [])]) {
      this.toggleAssignment(field, option, false);
    }
  }
  toggleAssignment(field: any, option: string, checked: boolean) {
    if (this.s.locked(field) || (field.label === 'Roles' && this.s.userRoleLocked(option))) return;
    const selected: string[] = this.s.wizard.values[field.label] || [];
    this.s.setField(field, checked ? [...new Set([...selected, option])] : selected.filter(value => value !== option));
  }
  audienceExpanded = false;
  canAddOpen = false;
  canAddSearch = '';
  private focusCanAdd = false;
  filteredCanAddRoles() {
    return this.s.allRoleOptions().filter((role: string) => this.s.labelRole(role).toLowerCase().includes(this.canAddSearch.trim().toLowerCase()));
  }
  clearCanAdd() {
    for (const role of [...(this.s.wizard.values['Can add'] || [])]) {
      this.s.toggleCanAdd(role, false);
    }
  }
  setModuleScope(module: string, value: string) {
    this.s.setField({ label: 'Module scopes' }, { ...this.s.wizard.values['Module scopes'], [module]: value });
  }
  reviewCanAdd() {
    this.s.reviewCanAdd();
    this.focusCanAdd = true;
  }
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
  async upload(field: any, event: Event) {
    if (field.label === 'Event attachment') {
      const input = event.target as HTMLInputElement;
      const file = input.files?.[0];
      if (!file) return;
      if (file.size > 2 * 1024 * 1024 || !/\.(pdf|docx?|png|jpe?g|webp)$/i.test(file.name)) {
        this.s.invalidField = field.label;
        this.s.error = 'Choose a PDF, Word document or image up to 2 MB.';
        input.value = '';
        return;
      }
      if (this.s.invalidField === field.label) {
        this.s.error = '';
        this.s.invalidField = '';
      }
    }
    await this.actions.upload(field, event);
  }
}
