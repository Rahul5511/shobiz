import { Injectable, inject } from '@angular/core';
import { WorkspaceService } from '../../../shared/workspace/data-access/workspace.service';
import { canOpenPlatformAdminPage } from '../../../core/permissions/platform-admin-policy';
import { ROLE_API_GATEWAY } from '../../../shared/workspace/models/role-api-gateway';
import {
  PermissionChange,
  PERMISSION_FEATURES,
  permissionRoles,
  initialPermissionValues,
} from '../../../core/permissions/feature-permissions';
/** Uses the API adapter supplied by the shell; isolated demo/tests retain the local adapter. */
@Injectable()
export class PermissionRepository {
  private readonly api = inject(ROLE_API_GATEWAY, { optional: true });
  private readonly workspace = inject(WorkspaceService);
  get canConfigure() {
    return canOpenPlatformAdminPage(this.workspace.role, 'RolePermissions');
  }
  async load() {
    if (!this.canConfigure) throw new Error('Only Platform Admin can configure permissions.');
    if (this.api) return this.api.matrix();
    const roles = permissionRoles(this.workspace.rows.RoleBuilder);
    return {
      roles,
      features: PERMISSION_FEATURES,
      values: initialPermissionValues(
        roles,
        PERMISSION_FEATURES,
        this.workspace.featurePermissionValues,
      ),
    };
  }
  async save(changes: PermissionChange[]) {
    if (!this.canConfigure)
      return { success: false, error: 'Only Platform Admin can configure permissions.' };
    if (this.api) return this.api.savePermissions(changes);
    return this.workspace.saveFeaturePermissions(changes);
  }
}
