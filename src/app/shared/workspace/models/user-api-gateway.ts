import { ListPage, ListQuery } from './list-pagination';
import { InjectionToken } from '@angular/core';
import { WorkspaceRoleRecord } from './role-api-gateway';

export interface WorkspaceUserRecord {
  id: string;
  values: string[];
  details: Record<string, any>;
  flow: string;
  addedBy?: string;
  addedByLabel?: string;
  history?: Record<string, unknown>[];
}
export interface UserAssignmentIds {
  clientIds?: string[];
  eventIds?: number[];
  cityIds?: number[];
}
export interface UserApiGateway {
  load(): Promise<WorkspaceUserRecord[]>;
  loadPage?(query: ListQuery): Promise<ListPage<WorkspaceUserRecord>>;
  roleOptions(): string[];
  loadRoleOptions?(): Promise<void>;
  setRoleCatalog?(roles: readonly WorkspaceRoleRecord[]): void;
  get(id: string): Promise<WorkspaceUserRecord>;
  save(
    id: string | undefined,
    values: Record<string, any>,
    assignments: UserAssignmentIds,
  ): Promise<WorkspaceUserRecord>;
  changeStatus(id: string, status: 'ACTIVE' | 'SUSPENDED'): Promise<WorkspaceUserRecord>;
}
export const USER_API_GATEWAY = new InjectionToken<UserApiGateway>('User API gateway');
