import { ListPage, ListQuery } from '../../../shared/workspace/models/list-pagination';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { SessionTokens } from '../../../core/services/login/session-tokens.service';
import {
  PermissionChange,
  PermissionFeature,
  PermissionLevel,
  legacyMapping,
} from '../../../core/permissions/feature-permissions';
import { normalizeRoleScopes, roleScopeSummary } from '../../../core/permissions/role-scopes';
import {
  RoleApiGateway,
  WorkspaceRoleRecord,
} from '../../../shared/workspace/models/role-api-gateway';
import {
  PermissionView,
  RoleView,
  UpdateRoleRequest,
  ModuleScope,
  RoleStatus,
} from '../models/access-api.models';
import { PermissionsService } from '../services/permissions.service';
import { RolesService } from '../services/roles.service';

@Injectable()
export class ApiRoleGateway implements RoleApiGateway {
  private readonly rolesApi = inject(RolesService);
  private readonly permissionsApi = inject(PermissionsService);
  private readonly tokens = inject(SessionTokens);
  private roles: readonly RoleView[] = [];
  private catalog: readonly PermissionView[] = [];
  private readonly baseline = new Map<string, RoleView>();

  private isLocked(role: RoleView): boolean {
    return role.locked === true || role.code === 'PLATFORM_ADMIN';
  }

  async load(): Promise<WorkspaceRoleRecord[]> {
    const token = this.tokens.requireAccessToken();
    const [roles, catalog] = await Promise.all([
      firstValueFrom(this.rolesApi.list(token)),
      firstValueFrom(this.permissionsApi.list(token)),
    ]);
    this.roles = roles;
    this.catalog = catalog;
    this.baseline.clear();
    for (const role of roles) if (role.id) this.baseline.set(role.id, role);
    return roles.map((role) => this.record(role));
  }

  async loadPage(query: ListQuery): Promise<ListPage<WorkspaceRoleRecord>> {
    const token = this.tokens.requireAccessToken();
    const [response, catalog] = await Promise.all([
      firstValueFrom(
        this.rolesApi.listPage(
          {
            page: query.page,
            size: query.size,
            search: query.search || undefined,
            keyword: query.keyword || undefined,
            status: (query.status?.toUpperCase() as RoleStatus) || undefined,
          },
          token,
        ),
      ),
      firstValueFrom(this.permissionsApi.list(token)),
    ]);
    this.roles = response.items ?? [];
    this.catalog = catalog;
    this.baseline.clear();
    for (const role of this.roles) if (role.id) this.baseline.set(role.id, role);
    return {
      items: this.roles.map((role) => this.record(role)),
      totalElements: response.totalElements ?? this.roles.length,
      totalPages:
        response.totalPages ??
        Math.ceil((response.totalElements ?? this.roles.length) / query.size),
    };
  }

  private mapping(code: string): [string, PermissionLevel] | undefined {
    if (legacyMapping[code]) return legacyMapping[code];
    const match = /^(.+)\.(view|manage)$/.exec(code);
    if (!match) return undefined;
    return [match[1].replace(/_/g, '-'), match[2] === 'view' ? 'V' : 'M'];
  }

  private features(): PermissionFeature[] {
    const result = new Map<string, PermissionFeature>();
    for (const item of this.catalog) {
      const mapping = item.code && this.mapping(item.code);
      if (!mapping) continue;
      const [id, level] = mapping;
      let feature = result.get(id);
      if (!feature) {
        feature = {
          id,
          name: item.featureName || item.code!.replace(/\.(view|manage)$/, '').replace(/_/g, ' '),
          module: item.module?.name || item.module?.code || 'Other',
          description: '',
          manageDescription: '',
          allowedLevels: ['N'],
        };
        result.set(id, feature);
      }
      if (item.featureName) feature.name = item.featureName;
      const text = item.helpText || item.description || '';
      if (level === 'V') feature.description = text;
      else feature.manageDescription = text;
      if (!feature.allowedLevels!.includes(level)) feature.allowedLevels!.push(level);
    }
    return [...result.values()].map((feature) => ({
      ...feature,
      description: feature.description || feature.manageDescription || '',
      allowedLevels: (['M', 'V', 'N'] as PermissionLevel[]).filter((level) =>
        feature.allowedLevels!.includes(level),
      ),
    }));
  }

  permissionFeatures() {
    return this.features();
  }

  private levels(role: RoleView): Record<string, PermissionLevel> {
    const result = Object.fromEntries(
      this.features().map((feature) => [feature.id, 'N']),
    ) as Record<string, PermissionLevel>;
    for (const code of role.permissions || []) {
      const mapping = this.mapping(code);
      if (mapping && (mapping[1] === 'M' || result[mapping[0]] !== 'M'))
        result[mapping[0]] = mapping[1];
    }
    return result;
  }

  private record(role: RoleView): WorkspaceRoleRecord {
    if (!role.id || !role.name)
      throw new Error('The role API returned a role without an ID or name.');
    const scopes: Record<string, string> = {};
    for (const item of this.catalog)
      if (item.module?.code && item.module.name) {
        const scope = role.moduleScopes?.[item.module.code] || 'ASSIGNED';
        scopes[item.module.name] = scope === 'ALL' ? 'All' : scope === 'OWN' ? 'Own' : 'Assigned';
      }
    const normalized = normalizeRoleScopes(scopes);
    return {
      id: role.id,
      flow: 'RoleBuilder',
      locked: this.isLocked(role),
      grants: [...(role.permissions || [])],
      values: [
        role.name,
        role.description || '',
        `${role.permissions?.length || 0} granted`,
        roleScopeSummary(normalized),
        role.status === 'DRAFT' ? 'Draft' : 'Active',
      ],
      details: {
        'Role Name': role.name,
        'Role Code': role.code,
        Description: role.description || '',
        'Role type': role.type === 'CLIENT' ? 'Client' : 'Internal',
        'Feature permissions': this.levels(role),
        'Module scopes': normalized,
        'Granted permissions': [...(role.permissions || [])],
        'Can add': (role.canAdd || []).map(
          (id) => this.roles.find((item) => item.id === id)?.name || id,
        ),
      },
    };
  }

  async get(id: string): Promise<WorkspaceRoleRecord> {
    const role = await firstValueFrom(this.rolesApi.get(id, this.tokens.requireAccessToken()));
    this.baseline.set(id, role);
    return this.record(role);
  }

  private permissions(
    levels: Record<string, PermissionLevel>,
    original: readonly string[],
    previous: Record<string, PermissionLevel>,
  ): string[] {
    const result = new Set(original);
    for (const [feature, level] of Object.entries(levels)) {
      if (level === previous[feature]) continue;
      const entries = this.catalog.filter(
        (item) => item.code && this.mapping(item.code)?.[0] === feature,
      );
      const selected = entries.filter((item) => {
        const mapped = this.mapping(item.code!)!;
        return level === 'M' || level === mapped[1];
      });
      if (level !== 'N' && !selected.some((item) => this.mapping(item.code!)![1] === level))
        throw new Error(
          `The permission catalog does not support ${level === 'M' ? 'Manage' : 'View'} for ${feature}.`,
        );
      for (const code of original) if (this.mapping(code)?.[0] === feature) result.delete(code);
      for (const item of selected) if (level !== 'N') result.add(item.code!);
    }
    return [...result];
  }

  private request(role: RoleView): UpdateRoleRequest {
    if (!role.name)
      throw new Error('The role API returned an incomplete role. Reload before saving.');
    return {
      name: role.name,
      description: role.description ?? undefined,
      permissions: role.permissions || [],
      status: role.status,
      type: role.type,
      moduleScopes: role.moduleScopes,
      canAdd: role.canAdd,
    };
  }

  async save(id: string | undefined, values: Record<string, any>): Promise<WorkspaceRoleRecord> {
    const original = id
      ? await firstValueFrom(this.rolesApi.get(id, this.tokens.requireAccessToken()))
      : undefined;
    if (original && this.isLocked(original)) throw new Error('This locked role cannot be changed.');
    const baseline = id && this.baseline.get(id);
    if (original && baseline && JSON.stringify(original) !== JSON.stringify(baseline))
      throw new Error('This role changed since it was opened. Reopen the role before saving.');
    const moduleScopes: Record<string, ModuleScope> = { ...original?.moduleScopes };
    for (const item of this.catalog)
      if (item.module?.code && item.module.name) {
        const value = values['Module scopes']?.[item.module.name];
        if (value)
          moduleScopes[item.module.code] =
            value === 'All' ? 'ALL' : value === 'Own' ? 'OWN' : 'ASSIGNED';
      }
    const canAdd = (values['Can add'] || []).map((name: string) => {
      const role = this.roles.find((item) => item.name === name || item.id === name);
      if (!role?.id) throw new Error(`Reload roles before assigning ${name}.`);
      return role.id;
    });
    const request: UpdateRoleRequest = {
      name: String(values['Role Name']).trim(),
      description: values['Description'] || '',
      status: original?.status || 'ACTIVE',
      type: values['Role type'] === 'Client' ? 'CLIENT' : 'INTERNAL',
      moduleScopes,
      canAdd,
      permissions: this.permissions(
        values['Feature permissions'] || {},
        original?.permissions || [],
        original ? this.levels(original) : {},
      ),
    };
    const token = this.tokens.requireAccessToken();
    const saved = id
      ? await firstValueFrom(this.rolesApi.update(id, request, token))
      : await firstValueFrom(
          this.rolesApi.create({ ...request, code: this.newCode(request.name) }, token),
        );
    this.roles = [...this.roles.filter((item) => item.id !== saved.id), saved];
    if (saved.id) this.baseline.set(saved.id, saved);
    return this.record(saved);
  }

  private newCode(name: string): string {
    let code = name
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    if (!/^[A-Z]/.test(code)) code = `ROLE_${code}`;
    if (code.length < 2) code += '_ROLE';
    code = code.slice(0, 64);
    if (this.roles.some((role) => role.code === code))
      code = `${code.slice(0, 55)}_${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    return code;
  }

  async delete(id: string): Promise<void> {
    const role = await firstValueFrom(this.rolesApi.get(id, this.tokens.requireAccessToken()));
    if (this.isLocked(role)) throw new Error('This locked role cannot be deleted.');
    await firstValueFrom(this.rolesApi.delete(id, this.tokens.requireAccessToken()));
    this.roles = this.roles.filter((role) => role.id !== id);
    this.baseline.delete(id);
  }

  async matrix() {
    await this.load();
    const roles = this.roles.map((role) => ({
      id: role.id!,
      name: role.name!,
      abbreviation: role.code || role.name!,
      fixed: this.isLocked(role),
      apiManaged: true,
      type: role.type === 'CLIENT' ? ('Client' as const) : ('Internal' as const),
      permissions: this.levels(role),
    }));
    return {
      roles,
      features: this.features(),
      values: Object.fromEntries(roles.map((role) => [role.id, role.permissions])),
    };
  }

  async savePermissions(changes: PermissionChange[]) {
    const ids = [...new Set(changes.map((change) => change.roleId))];
    const updates: { id: string; request: UpdateRoleRequest }[] = [];
    for (const id of ids) {
      const role = await firstValueFrom(this.rolesApi.get(id, this.tokens.requireAccessToken()));
      const baseline = this.baseline.get(id);
      if (
        !baseline ||
        this.isLocked(role) ||
        JSON.stringify([...(role.permissions || [])].sort()) !==
          JSON.stringify([...(baseline.permissions || [])].sort())
      )
        throw new Error(
          'Permissions changed since this view was loaded. Discard changes to reload.',
        );
      const levels = this.levels(role);
      const next = { ...levels };
      for (const change of changes.filter((item) => item.roleId === id)) {
        if (levels[change.featureId] !== change.previous)
          throw new Error('Reload permissions before saving.');
        next[change.featureId] = change.next;
      }
      updates.push({
        id,
        request: {
          ...this.request(role),
          permissions: this.permissions(next, role.permissions || [], levels),
        },
      });
    }
    let completed = 0;
    try {
      for (const update of updates) {
        const saved = await firstValueFrom(
          this.rolesApi.update(update.id, update.request, this.tokens.requireAccessToken()),
        );
        this.baseline.set(update.id, saved);
        completed++;
      }
    } catch (error) {
      if (completed)
        throw new Error(
          `${completed} role(s) saved before another save failed. Discard changes to reload the server state.`,
        );
      throw error;
    }
    return { success: true };
  }
}
