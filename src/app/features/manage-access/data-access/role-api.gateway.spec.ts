import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ApiRoleGateway } from './role-api.gateway';
import { RolesService } from '../services/roles.service';
import { PermissionsService } from '../services/permissions.service';
import { SessionTokens } from '../../../core/services/login/session-tokens.service';
import { RoleView, UpdateRoleRequest } from '../models/access-api.models';

describe('API role adapter', () => {
  const role: RoleView = {
    id: 'role-1',
    code: 'STAGE_MANAGER',
    name: 'Stage manager',
    status: 'ACTIVE',
    type: 'INTERNAL',
    permissions: ['event_details.view', 'future.custom'],
    moduleScopes: { events: 'OWN' },
    canAdd: ['role-2'],
  };
  let api: {
    list: ReturnType<typeof vi.fn>;
    get: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
  };
  let gateway: ApiRoleGateway;
  beforeEach(() => {
    api = {
      list: vi.fn(() => of([role, { ...role, id: 'role-2', code: 'OTHER', name: 'Other' }])),
      get: vi.fn(() => of(role)),
      create: vi.fn((request) => of({ ...request, id: 'created' })),
      update: vi.fn((id, request) => of({ ...role, ...request, id })),
      delete: vi.fn(() => of(undefined)),
    };
    TestBed.configureTestingModule({
      providers: [
        ApiRoleGateway,
        { provide: RolesService, useValue: api },
        {
          provide: PermissionsService,
          useValue: {
            list: vi.fn(() =>
              of([
                { code: 'event_details.view', module: { code: 'events', name: 'Events' } },
                { code: 'event_details.manage', module: { code: 'events', name: 'Events' } },
              ]),
            ),
          },
        },
        { provide: SessionTokens, useValue: { requireAccessToken: () => 'token' } },
      ],
    });
    gateway = TestBed.inject(ApiRoleGateway);
  });

  it('loads server IDs, catalog permissions, scopes and assignable role names', async () => {
    const rows = await gateway.load();
    expect(rows[0].id).toBe('role-1');
    expect(rows[0].details['Feature permissions']['event-details']).toBe('V');
    expect(rows[0].details['Module scopes'].Events).toBe('Own');
    expect(rows[0].details['Can add']).toEqual(['Other']);
    expect(api.list).toHaveBeenCalledWith('token');
  });

  it('saves existing form values without sending PII or changing immutable code', async () => {
    const rows = await gateway.load();
    await gateway.save('role-1', {
      ...rows[0].details,
      'Role Name': 'Renamed',
      'Contact details access': { Database: 'With PII' },
      'Feature permissions': { ...rows[0].details['Feature permissions'], 'event-details': 'M' },
    });
    const request = api.update.mock.calls[0][1] as UpdateRoleRequest;
    expect(request.permissions).toEqual(
      expect.arrayContaining(['event_details.view', 'event_details.manage', 'future.custom']),
    );
    expect(request.canAdd).toEqual(['role-2']);
    expect(request.moduleScopes).toEqual({ events: 'OWN' });
    expect(Object.keys(request).sort()).toEqual(
      ['name', 'description', 'status', 'type', 'moduleScopes', 'canAdd', 'permissions'].sort(),
    );
    expect(request.name).toBe('Renamed');
  });

  it('creates a valid immutable code from the existing role name field', async () => {
    await gateway.load();
    await gateway.save(undefined, {
      'Role Name': '1 new role',
      'Role type': 'Internal',
      'Feature permissions': { 'event-details': 'V' },
      'Can add': [],
      'Module scopes': {},
    });
    expect(api.create.mock.calls[0][0].code).toMatch(/^[A-Z][A-Z0-9_]{1,63}$/);
  });

  it('removes only the edited permission family and preserves role metadata', async () => {
    await gateway.matrix();
    await gateway.savePermissions([
      { roleId: 'role-1', featureId: 'event-details', previous: 'V', next: 'N' },
    ]);
    expect(api.update.mock.calls[0][1]).toEqual({
      name: role.name,
      description: undefined,
      status: 'ACTIVE',
      type: 'INTERNAL',
      permissions: ['future.custom'],
      moduleScopes: { events: 'OWN' },
      canAdd: ['role-2'],
    });
  });

  it('honors server locks for non-admin roles across all write paths', async () => {
    const locked = { ...role, locked: true };
    api.list.mockReturnValue(of([locked]));
    api.get.mockReturnValue(of(locked));
    const rows = await gateway.load();
    expect(rows[0].locked).toBe(true);
    expect((await gateway.matrix()).roles[0].fixed).toBe(true);
    await expect(gateway.save(role.id, rows[0].details)).rejects.toThrow('locked');
    await expect(gateway.delete(role.id!)).rejects.toThrow('locked');
    await expect(
      gateway.savePermissions([
        { roleId: role.id!, featureId: 'event-details', previous: 'V', next: 'N' },
      ]),
    ).rejects.toThrow();
    expect(api.update).not.toHaveBeenCalled();
    expect(api.delete).not.toHaveBeenCalled();
  });

  it('rejects concurrent permission changes before writing', async () => {
    await gateway.matrix();
    api.get.mockReturnValue(of({ ...role, permissions: [] }));
    await expect(
      gateway.savePermissions([
        { roleId: 'role-1', featureId: 'event-details', previous: 'V', next: 'M' },
      ]),
    ).rejects.toThrow('changed');
    expect(api.update).not.toHaveBeenCalled();
  });

  it('reports partial batch saves and propagates delete failures', async () => {
    await gateway.matrix();
    api.get.mockImplementation((id: string) => of({ ...role, id }));
    api.update
      .mockImplementationOnce((id, request) => of({ ...role, ...request, id }))
      .mockImplementationOnce(() => throwError(() => new Error('failure')));
    await expect(
      gateway.savePermissions(
        ['role-1', 'role-2'].map((roleId) => ({
          roleId,
          featureId: 'event-details',
          previous: 'V' as const,
          next: 'N' as const,
        })),
      ),
    ).rejects.toThrow('1 role(s) saved');
    api.delete.mockReturnValue(throwError(() => new Error('Role in use')));
    await expect(gateway.delete('role-1')).rejects.toThrow('Role in use');
  });
  it('builds only API catalog features and uses API names, groups and level help text', async () => {
    TestBed.inject(PermissionsService).list = vi.fn(() =>
      of([
        {
          code: 'new_feature.manage',
          featureName: 'New feature from API',
          helpText: 'Manage API help',
          module: { code: 'new', name: 'New API module' },
        },
        {
          code: 'new_feature.view',
          featureName: 'New feature from API',
          helpText: 'View API help',
          module: { code: 'new', name: 'New API module' },
        },
        { code: 'new_feature.pii', featureName: null, helpText: null },
      ]),
    );
    await gateway.load();
    expect(gateway.permissionFeatures()).toEqual([
      {
        id: 'new-feature',
        name: 'New feature from API',
        module: 'New API module',
        description: 'View API help',
        manageDescription: 'Manage API help',
        allowedLevels: ['M', 'V', 'N'],
      },
    ]);
  });

  it('saves newly introduced API permissions without a static feature definition', async () => {
    TestBed.inject(PermissionsService).list = vi.fn(() =>
      of([
        { code: 'new_feature.view', featureName: 'New feature' },
        { code: 'new_feature.manage', featureName: 'New feature' },
      ]),
    );
    await gateway.load();
    await gateway.save(undefined, {
      'Role Name': 'API role',
      'Role type': 'Internal',
      'Can add': [],
      'Feature permissions': { 'new-feature': 'M' },
    });
    expect(api.create.mock.calls[0][0].permissions).toEqual([
      'new_feature.view',
      'new_feature.manage',
    ]);
  });

  it('does not substitute static permissions for an empty API catalog', async () => {
    TestBed.inject(PermissionsService).list = vi.fn(() => of([]));
    await gateway.load();
    expect(gateway.permissionFeatures()).toEqual([]);
  });
});
