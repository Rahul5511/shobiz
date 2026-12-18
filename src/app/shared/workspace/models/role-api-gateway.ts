import { ListPage, ListQuery } from './list-pagination';
import { InjectionToken } from '@angular/core';
import {
  PermissionChange,
  PermissionFeature,
  PermissionRole,
  PermissionValues,
} from '../../../core/permissions/feature-permissions';

export interface WorkspaceRoleRecord {
  id: string;
  values: string[];
  details: Record<string, any>;
  grants: string[];
  flow: string;
  locked: boolean;
}

/** The shell supplies the feature implementation; shared workspace does not import feature APIs. */
export interface RoleApiGateway {
  permissionFeatures(): PermissionFeature[];
  load(): Promise<WorkspaceRoleRecord[]>;
  loadPage?(query: ListQuery): Promise<ListPage<WorkspaceRoleRecord>>;
  get(id: string): Promise<WorkspaceRoleRecord>;
  save(id: string | undefined, values: Record<string, any>): Promise<WorkspaceRoleRecord>;
  delete(id: string): Promise<void>;
  matrix(): Promise<{
    roles: PermissionRole[];
    features: PermissionFeature[];
    values: PermissionValues;
  }>;
  savePermissions(changes: PermissionChange[]): Promise<{ success: boolean; error?: string }>;
}

export const ROLE_API_GATEWAY = new InjectionToken<RoleApiGateway>('Role API gateway');
