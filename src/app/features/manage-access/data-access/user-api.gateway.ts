import { ListPage, ListQuery } from '../../../shared/workspace/models/list-pagination';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { SessionTokens } from '../../../core/services/login/session-tokens.service';
import { canonicalRole } from '../../../core/permissions/role-access';
import {
  UserApiGateway,
  UserAssignmentIds,
  WorkspaceUserRecord,
} from '../../../shared/workspace/models/user-api-gateway';
import {
  RoleView,
  UserSecurityResponse,
  PlatformRoleView,
  UserStatus,
} from '../models/access-api.models';
import { UsersService } from '../services/users.service';
import { RolesService } from '../services/roles.service';
import { WorkspaceRoleRecord } from '../../../shared/workspace/models/role-api-gateway';

@Injectable()
export class ApiUserGateway implements UserApiGateway {
  private readonly users = inject(UsersService);
  private readonly roles = inject(RolesService);
  private readonly tokens = inject(SessionTokens);
  private catalog: readonly RoleView[] = [];

  async load(): Promise<WorkspaceUserRecord[]> {
    const token = this.tokens.requireAccessToken();
    const first = await firstValueFrom(this.users.search({ page: 0, size: 100 }, token));
    const items = [...(first.items || [])];
    const pages =
      first.totalPages ??
      (first.totalElements !== undefined ? Math.ceil(first.totalElements / 100) : undefined);
    let more = (first.items?.length || 0) === 100;
    for (let page = 1; pages !== undefined ? page < pages : more; page++) {
      const response = await firstValueFrom(this.users.search({ page, size: 100 }, token));
      items.push(...(response.items || []));
      more = (response.items?.length || 0) === 100;
    }
    return items.map((user) => this.record(user));
  }

  async loadPage(query: ListQuery): Promise<ListPage<WorkspaceUserRecord>> {
    const token = this.tokens.requireAccessToken();
    const search = [query.search, query.keyword].filter(Boolean).join(' ').trim();
    const response = await firstValueFrom(
        this.users.search(
          {
            page: query.page,
            size: query.size,
            q: search.length >= 3 ? search : undefined,
            status:
              query.status === 'Disabled'
                ? 'SUSPENDED'
                : (query.status?.toUpperCase() as UserStatus) || undefined,
          },
          token,
        ),
      );
    return {
      items: (response.items ?? []).map((user) => this.record(user)),
      totalElements: response.totalElements ?? response.items?.length ?? 0,
      totalPages:
        response.totalPages ??
        Math.ceil((response.totalElements ?? response.items?.length ?? 0) / query.size),
    };
  }

  roleOptions(): string[] {
    return [
      ...new Set(
        this.catalog
          .filter((role) => role.code !== 'PLATFORM_ADMIN' && role.status !== 'DRAFT')
          .map((role) => canonicalRole(role.name || role.code || ''))
          .filter(Boolean),
      ),
    ];
  }

  async loadRoleOptions(): Promise<void> {
    this.catalog = await firstValueFrom(this.roles.list(this.tokens.requireAccessToken()));
  }

  setRoleCatalog(roles: readonly WorkspaceRoleRecord[]): void {
    this.catalog = roles.map(role => ({
      id: role.id,
      name: role.values[0],
      code: role.details['Role Code'],
      status: role.values[4] === 'Draft' ? 'DRAFT' : 'ACTIVE',
    }));
  }

  async get(id: string): Promise<WorkspaceUserRecord> {
    return this.record(await firstValueFrom(this.users.get(id, this.tokens.requireAccessToken())));
  }

  private record(user: UserSecurityResponse): WorkspaceUserRecord {
    if (!user.id || !user.email)
      throw new Error('The user API returned an account without an ID or email.');
    const roles = (user.roles || []).map((role) =>
      canonicalRole(
        this.catalog.find((item) => item.id === role.id)?.name || role.name || role.code || '',
      ),
    );
    const status =
      user.status === 'SUSPENDED'
        ? 'Disabled'
        : user.status
          ? user.status[0] + user.status.slice(1).toLowerCase()
          : 'Pending';
    return {
      id: user.id,
      flow: 'Admin',
      addedBy: user.addedById || user.addedByName || undefined,
      addedByLabel: user.addedByName || undefined,
      values: [user.name || user.email, user.email, roles.join(', '), '', status],
      details: {
        Name: user.name || '',
        Email: user.email,
        Roles: roles,
        'Account status': status,
        'API status': user.status,
        'API role IDs': (user.roles || []).map((role) => role.id),
        'Email verified': user.emailVerified,
        'Phone verified': user.phoneVerified,
        'Account locked': user.locked,
        'Locked until': user.lockedUntil,
        'Platform admin': user.platformAdmin,
        'Mapped client IDs': user.clientId ? [user.clientId] : [],
        'Mapped event IDs': user.eventIds || [],
        'Mapped city IDs': user.cityIds || [],
      },
    };
  }

  private roleIds(names: string[], existing?: UserSecurityResponse): string[] {
    const selected = names.flatMap((name) => {
      const matches = this.catalog.filter(
        (role) =>
          role.id &&
          [role.id, role.name, role.code].some(
            (value) => value && canonicalRole(value) === canonicalRole(name),
          ),
      );
      const held = existing?.roles?.filter(
        (role) =>
          role.id &&
          [role.name, role.code].some(
            (value) => value && canonicalRole(value) === canonicalRole(name),
          ),
      );
      if (
        held?.length &&
        (matches.length !== 1 || held.some((role) => role.code === 'PLATFORM_ADMIN'))
      )
        return held.map((role) => role.id!);
      if (matches.length !== 1)
        throw new Error(
          `The role "${name}" cannot be identified uniquely. Refresh the role catalog before saving.`,
        );
      if (matches[0].code === 'PLATFORM_ADMIN' || matches[0].status === 'DRAFT')
        throw new Error('This role cannot be assigned to a user.');
      return [matches[0].id!];
    });
    for (const role of existing?.roles || [])
      if (role.code === 'PLATFORM_ADMIN' && role.id) selected.push(role.id);
    return [...new Set(selected)];
  }

  /** The existing workspace uses an array; the API accepts one client or an empty string. */
  private clientAssignment(assignments: UserAssignmentIds): { clientId?: string } {
    if (assignments.clientIds === undefined) return {};
    if (assignments.clientIds.length > 1)
      throw new Error('Only one client can be assigned to a user.');
    return { clientId: assignments.clientIds[0] ?? '' };
  }

  async save(
    id: string | undefined,
    values: Record<string, any>,
    assignments: UserAssignmentIds,
  ): Promise<WorkspaceUserRecord> {
    const token = this.tokens.requireAccessToken();
    const existing = id ? await firstValueFrom(this.users.get(id, token)) : undefined;
    // The current PUT contract clears the client when omitted, unlike event/city arrays.
    const client = this.clientAssignment(
      assignments.clientIds === undefined && existing
        ? { clientIds: existing.clientId ? [existing.clientId] : [] }
        : assignments,
    );
    const eventAssignments = {
      ...(assignments.eventIds !== undefined
        ? { eventIds: [...new Set(assignments.eventIds)] }
        : {}),
      ...(assignments.cityIds !== undefined ? { cityIds: [...new Set(assignments.cityIds)] } : {}),
    };
    const roleIds = this.roleIds(values['Roles'] || [], existing);
    if (!roleIds.length) throw new Error('Select at least one role.');
    const name = String(values['Name'] ?? existing?.name ?? '').trim();
    if (!name) throw new Error('Enter the user name.');
    if (id && existing) {
      await firstValueFrom(
        this.users.update(
          id,
          {
            name,
            roleIds,
            ...client,
            ...eventAssignments,
          },
          token,
        ),
      );
      const requestedStatus =
        values['Account status'] === 'Disabled'
          ? 'SUSPENDED'
          : values['Account status'] === 'Active'
            ? 'ACTIVE'
            : undefined;
      if (requestedStatus && requestedStatus !== existing.status) {
        try {
          return await this.changeStatus(id, requestedStatus);
        } catch (error) {
          throw new Error(
            'The name and roles were saved, but the status could not be confirmed. Refresh the user before retrying.',
          );
        }
      }
      const roles = roleIds
        .map(
          (roleId) =>
            this.catalog.find((role) => role.id === roleId) ||
            existing.roles?.find((role) => role.id === roleId),
        )
        .filter((role): role is PlatformRoleView => !!role);
      return this.record({
        ...existing,
        name,
        roles,
        ...client,
        ...eventAssignments,
      });
    }
    const email = String(values['Email'] || '')
      .trim()
      .toLowerCase();
    const response = await firstValueFrom(
      this.users.create(
        {
          email,
          name,
          roleIds,
          ...client,
          ...eventAssignments,
        },
        token,
      ),
    );
    if (!response.userId)
      throw new Error(
        'The account was created but its ID was missing. Refresh the user list before continuing.',
      );
    return this.record({
      id: response.userId,
      email,
      name,
      status: response.status || 'PENDING',
      roles:
        response.roles ||
        roleIds.map((roleId) => this.catalog.find((role) => role.id === roleId)!).filter(Boolean),
      ...client,
      ...eventAssignments,
    });
  }

  async changeStatus(id: string, status: 'ACTIVE' | 'SUSPENDED'): Promise<WorkspaceUserRecord> {
    await firstValueFrom(this.users.changeStatus(id, { status }, this.tokens.requireAccessToken()));
    try {
      return await this.get(id);
    } catch {
      throw new Error(
        'The status was saved, but updated user details could not be loaded. Refresh the list.',
      );
    }
  }
}
