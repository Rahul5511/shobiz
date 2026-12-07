import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgageInput } from '../../../design-system';
import {
  FIXED_FEATURE_SCOPES,
  ROLE_SCOPE_MODULES,
  ModuleScope,
} from '../../../../core/permissions/role-scopes';

@Component({
  selector: 'app-role-scopes',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NgageInput],
  templateUrl: './role-scopes.html',
  styleUrl: './role-scopes.css',
})
export class RoleScopesComponent {
  readonly value = input.required<Record<string, ModuleScope | ''>>();
  readonly showErrors = input(false);
  readonly changed = output<Record<string, ModuleScope | ''>>();
  readonly modules = ROLE_SCOPE_MODULES;
  readonly fixedScopes = FIXED_FEATURE_SCOPES;

  isInvalid(module: string) {
    return !['All', 'Assigned', 'Own'].includes(this.value()[module]);
  }

  select(module: string, scope: ModuleScope) {
    if (scope === 'All' || scope === 'Assigned' || scope === 'Own')
      this.changed.emit({ ...this.value(), [module]: scope });
  }
}
