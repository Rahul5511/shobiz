import { TestBed } from '@angular/core/testing';
import { WorkspaceService } from '../../../shared/workspace/data-access/workspace.service';
import {
  ROLE_API_GATEWAY,
  WorkspaceRoleRecord,
} from '../../../shared/workspace/models/role-api-gateway';
import { AuthService } from '../../../core/services/login/platform-admin-session';
import { PERMISSION_FEATURES } from '../../../core/permissions/feature-permissions';
import { normalizeRoleScopes } from '../../../core/permissions/role-scopes';
import { PermissionRepository } from './permission.repository';

describe('Existing role UI with API adapter', () => {
  let workspace: WorkspaceService;
  let row: WorkspaceRoleRecord;
  let adapter: {
    load: ReturnType<typeof vi.fn>;
    get: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
    permissionFeatures: ReturnType<typeof vi.fn>;
    matrix: ReturnType<typeof vi.fn>;
    savePermissions: ReturnType<typeof vi.fn>;
  };
  beforeEach(() => {
    localStorage.clear();
    row = {
      id: 'server-id',
      values: ['API test role', '', '0 granted', 'Assigned', 'Draft'],
      details: {
        'Role Name': 'API test role',
        'Role type': 'Internal',
        'Module scopes': normalizeRoleScopes({}),
        'Feature permissions': Object.fromEntries(
          PERMISSION_FEATURES.map((feature) => [feature.id, 'N']),
        ),
        'Can add': [],
      },
      flow: 'RoleBuilder',
      locked: false,
      grants: [],
    };
    adapter = {
      load: vi.fn(async () => [structuredClone(row)]),
      get: vi.fn(async () => structuredClone(row)),
      save: vi.fn(async () => structuredClone(row)),
      delete: vi.fn(async () => undefined),
      permissionFeatures: vi.fn(() =>
        PERMISSION_FEATURES.map((feature) => ({ ...feature, allowedLevels: ['M', 'V', 'N'] })),
      ),
      matrix: vi.fn(async () => ({ roles: [], features: [], values: {} })),
      savePermissions: vi.fn(async () => ({ success: true })),
    };
    TestBed.configureTestingModule({
      providers: [
        WorkspaceService,
        PermissionRepository,
        { provide: ROLE_API_GATEWAY, useValue: adapter },
        {
          provide: AuthService,
          useValue: {
            session: { email: 'admin@example.com', name: 'Admin', role: 'Super User' },
            users: [],
          },
        },
      ],
    });
    workspace = TestBed.inject(WorkspaceService);
  });
  afterEach(() => vi.restoreAllMocks());

  async function edit() {
    await workspace.loadApiRoles();
    workspace.openTask('RoleBuilder', workspace.rows.RoleBuilder[0]);
    await vi.waitFor(() => expect(workspace.wizard).not.toBeNull());
  }

  it('replaces demo rows and preserves local PII across reloads and failed requests', async () => {
    await workspace.loadApiRoles();
    expect(workspace.rows.RoleBuilder.map((item: WorkspaceRoleRecord) => item.id)).toEqual([
      'server-id',
    ]);
    workspace.rows.RoleBuilder[0].details['Contact details access'].Database = 'With PII';
    adapter.load.mockRejectedValueOnce(new Error('Network unavailable'));
    await workspace.loadApiRoles();
    expect(workspace.error).toContain('Network unavailable');
    await workspace.loadApiRoles();
    expect(workspace.rows.RoleBuilder[0].details['Contact details access'].Database).toBe(
      'With PII',
    );
  });

  it('persists only local PII rather than API role definitions and permissions', async () => {
    await workspace.loadApiRoles();
    workspace.rows.RoleBuilder[0].details['Contact details access'].Database = 'With PII';
    workspace.persist();
    const stored = JSON.parse(localStorage.getItem('ngage-demo-data')!);
    expect(stored.rows.RoleBuilder).toBeUndefined();
    expect(stored.rows.RolePermissions).toBeUndefined();
    expect(stored.grants).toEqual({});
    expect(stored.featurePermissionValues).toEqual({});
    expect(stored.localRolePii['server-id'].Database).toBe('With PII');
    const restored = TestBed.runInInjectionContext(() => new WorkspaceService());
    await restored.loadApiRoles();
    expect(restored.rows.RoleBuilder[0].details['Contact details access'].Database).toBe('With PII');
  });

  it('keeps edits when the API rejects saving and prevents duplicate submissions', async () => {
    await edit();
    const wizard = workspace.wizard;
    adapter.save.mockRejectedValueOnce({ status: 403 });
    workspace.save();
    workspace.save();
    await vi.waitFor(() => expect(workspace.error).toContain('permission'));
    expect(adapter.save).toHaveBeenCalledTimes(1);
    expect(workspace.wizard).toBe(wizard);
    expect(workspace.roleSaving()).toBe(false);
    expect(workspace.roleSaveSuccess()).toBe('');
  });

  it('saves the existing form and retains PII locally after reloading', async () => {
    await edit();
    workspace.wizard.values['Contact details access'].Database = 'With PII';
    workspace.save();
    await vi.waitFor(() => expect(workspace.wizard).toBeNull());
    expect(adapter.save).toHaveBeenCalledWith(
      'server-id',
      expect.objectContaining({ 'Role Name': 'API test role' }),
    );
    await workspace.loadApiRoles();
    expect(workspace.rows.RoleBuilder[0].details['Contact details access'].Database).toBe(
      'With PII',
    );
  });

  it('keeps a draft in the list when deletion fails and removes it after success', async () => {
    await workspace.loadApiRoles();
    workspace.key = 'RoleBuilder';
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    adapter.delete.mockRejectedValueOnce({ status: 409 });
    workspace.remove(workspace.rows.RoleBuilder[0]);
    await vi.waitFor(() => expect(workspace.error).toContain('in use'));
    expect(workspace.rows.RoleBuilder).toHaveLength(1);
    workspace.remove(workspace.rows.RoleBuilder[0]);
    await vi.waitFor(() => expect(workspace.rows.RoleBuilder).toHaveLength(0));
  });

  it('routes the permission matrix through the API instead of local persistence', async () => {
    const repository = TestBed.inject(PermissionRepository);
    const localSave = vi.spyOn(workspace, 'saveFeaturePermissions');
    await repository.load();
    await repository.save([]);
    expect(adapter.matrix).toHaveBeenCalledOnce();
    expect(adapter.savePermissions).toHaveBeenCalledWith([]);
    expect(localSave).not.toHaveBeenCalled();
  });
  it('shares one pending save, then returns to the list and announces creation', async () => {
    await edit();
    workspace.wizard.row = null;
    workspace.wizard.values['Role Name'] = 'Created API role';
    let complete!: (value: WorkspaceRoleRecord) => void;
    adapter.save.mockImplementationOnce(
      () =>
        new Promise<WorkspaceRoleRecord>((resolve) => {
          complete = resolve;
        }),
    );
    workspace.save();
    workspace.save();
    expect(adapter.save).toHaveBeenCalledTimes(1);
    expect(workspace.roleSaving()).toBe(true);
    expect(workspace.roleSaveSuccess()).toBe('');
    complete({
      ...row,
      id: 'created-id',
      values: ['Created API role', '', '0 granted', 'Assigned', 'Active'],
    });
    await vi.waitFor(() => expect(workspace.roleSaving()).toBe(false));
    expect(workspace.wizard).toBeNull();
    expect(workspace.view).toBe('list');
    expect(
      workspace.rows.RoleBuilder.some((item: WorkspaceRoleRecord) => item.id === 'created-id'),
    ).toBe(true);
    expect(workspace.roleSaveSuccess()).toBe('Role successfully created.');
  });
});
