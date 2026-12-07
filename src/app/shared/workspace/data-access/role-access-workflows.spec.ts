import { TestBed } from '@angular/core/testing';
import { WorkspaceService } from './workspace.service';
import { AuthService } from '../../../core/services/login/platform-admin-session';
import { normalizeRoleScopes } from '../../../core/permissions/role-scopes';

describe('Follow-up role access workflows F-03 to F-06', () => {
  let s: WorkspaceService;
  let auth: any;
  beforeEach(() => {
    localStorage.clear();
    auth = {
      session: { email: 'superadmin@demo.local', name: 'Admin', roles: ['Super User'] },
      users: [],
      upsertDemoUser: vi.fn(),
      renameRole: vi.fn(),
      logout: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [WorkspaceService, { provide: AuthService, useValue: auth }],
    });
    s = TestBed.inject(WorkspaceService);
  });
  function createRole(name: string, extra: Record<string, unknown> = {}) {
    s.openTask('RoleBuilder');
    s.setField({ label: 'Module scopes' }, normalizeRoleScopes({}));
    s.setField({ label: 'Role Name' }, name);
    Object.assign(s.wizard.values, extra);
    s.save();
    expect(s.error).toBe('');
    return s.rows.RoleBuilder.find((row: any) => row.values[0] === name);
  }
  function signIn(roles: string[]) {
    auth.session = { email: 'reviewer@example.com', name: 'Reviewer', roles };
  }
  it('persists PII and Can add settings through save, reload and edit', () => {
    const row = createRole('PII reviewer', {
      'Contact details access': {
        Database: 'With PII',
        Registrations: 'No PII',
        Response: 'No PII',
      },
    });
    const restored = TestBed.runInInjectionContext(() => new WorkspaceService());
    restored.openTask(
      'RoleBuilder',
      restored.rows.RoleBuilder.find((item: any) => item.id === row.id),
    );
    expect(restored.wizard.values['Contact details access'].Database).toBe('With PII');
    expect(restored.wizard.values['Can add']).toEqual([]);
  });
  it('copies role access without copying its identity and saves an independent role', () => {
    s.openTask('RoleBuilder');
    s.setField({ label: 'Module scopes' }, normalizeRoleScopes({}));
    s.setField({ label: 'Role Name' }, 'Copied DB manager');
    s.copyRole('DB Manager');
    expect(s.wizard.values['Role Name']).toBe('Copied DB manager');
    expect(s.wizard.values['Feature permissions']['samples']).toBe('M');
    s.save();
    expect(s.error).toBe('');
    expect(s.accessForRoles(['Copied DB manager']).permissions['samples']).toBe('M');
    s.openTask(
      'RoleBuilder',
      s.rows.RoleBuilder.find((row: any) => row.values[0] === 'Copied DB manager'),
    );
    s.setRoleFeature('samples', 'N');
    s.save();
    expect(s.accessForRoles(['DB Manager']).permissions['samples']).toBe('M');
    expect(s.accessForRoles(['Copied DB manager']).permissions['samples']).toBe('N');
  });
  it('locks role type for held roles and rejects direct tampering at save', () => {
    const row = createRole('Held role');
    s.rows.Admin.push({
      id: 'holder',
      values: ['Holder', 'holder@example.com', '', '', 'Active'],
      details: { Roles: ['Held role'] },
    });
    s.openTask('RoleBuilder', row);
    expect(s.roleTypeLocked).toBe(true);
    s.setField({ label: 'Role type' }, 'Client');
    expect(s.wizard.values['Role type']).toBe('Internal');
    s.wizard.values['Role type'] = 'Client';
    s.save();
    expect(s.error).toContain('locked');
    expect(row.details['Role type']).toBe('Internal');
  });
  it('allows role type changes when no users hold the role', () => {
    const row = createRole('Unused role');
    s.openTask('RoleBuilder', row);
    s.setField({ label: 'Role type' }, 'Client');
    s.save();
    expect(s.error).toBe('');
    expect(row.details['Role type']).toBe('Client');
  });
  it('requires explicit Save anyway for Can add escalation and clears acknowledgement on edits', () => {
    s.openTask('RoleBuilder');
    s.setField({ label: 'Module scopes' }, normalizeRoleScopes({}));
    s.setField({ label: 'Role Name' }, 'Delegator');
    s.toggleCanAdd('Super User', true);
    s.save();
    expect(s.wizard.canAddWarningPending).toBe(true);
    expect(s.rows.RoleBuilder.some((row: any) => row.values[0] === 'Delegator')).toBe(false);
    s.wizard.canAddAcknowledged = true;
    s.setPii('Response', 'With PII');
    expect(s.wizard.canAddAcknowledged).toBe(false);
    s.wizard.canAddAcknowledged = true;
    s.save();
    expect(s.wizard).toBeNull();
  });
  it('filters Create User choices and rejects unauthorized roles before saving', () => {
    createRole('User creator', { 'Can add': ['Telecaller'] });
    // Telecaller has wider calling access, so explicitly acknowledge the review.
    if (s.wizard) {
      s.wizard.canAddAcknowledged = true;
      s.save();
    }
    signIn(['User creator']);
    s.openTask('Admin');
    expect(s.roleOptions()).toEqual(['Telecaller']);
    s.wizard.values.Name = 'Test';
    s.wizard.values.Email = 'test@example.com';
    s.wizard.values.Roles = ['Super User'];
    s.save();
    expect(s.error).toBeTruthy();
    expect(s.userRow('test@example.com')).toBeUndefined();
    expect(auth.upsertDemoUser).not.toHaveBeenCalled();
  });
  it('combines secondary role permissions, scopes, PII and Can add for preview and actual access', () => {
    createRole('Viewer', { 'Feature permissions': { clients: 'V', 'reports-and-downloads': 'V' } });
    createRole('Manager', {
      'Feature permissions': { clients: 'M', 'reports-and-downloads': 'V' },
      'Module scopes': normalizeRoleScopes({}, 'All'),
      'Contact details access': {
        Database: 'No PII',
        Registrations: 'With PII',
        Response: 'No PII',
      },
    });
    signIn(['Viewer', 'Manager']);
    expect(s.can('Clients')).toBe(true);
    expect(s.canViewPii('Registrations')).toBe(true);
    expect(s.effectiveAccess.scopes['Events']).toBe('All');
    signIn(['Manager', 'Viewer']);
    expect(s.can('Clients')).toBe(true);
    expect(s.canViewPii('Registrations')).toBe(true);
  });
  it('recognizes Platform Admin in any role position and protects the last administrator', () => {
    const admin = s.userRow('superadmin@demo.local');
    admin.details.Roles = ['DB Head', 'Super User'];
    expect(s.isPlatformAdmin).toBe(true);
    expect(s.canCreate('Events')).toBe(true);
    s.beginDisable(admin);
    expect(s.disableTarget).toBeNull();
    expect(s.error).toContain('last active');
  });
  it('masks contact screen/report data and strips PII columns from prepared sharing', () => {
    createRole('Private reviewer');
    signIn(['Private reviewer']);
    expect(
      s.contactProjection(
        { name: 'Jane', email: 'jane@example.com', mobile: '123', company: 'Acme' },
        'Registrations',
      ),
    ).toEqual({ name: 'Restricted', email: 'Restricted', mobile: 'Restricted', company: 'Acme' });
    expect(s.reportColumns(['Attendee', 'Email', 'Mobile', 'Employer'], 'Registrations')).toEqual([
      'Employer',
    ]);
    expect(
      s.prepareShare('Report', 'client@example.com', 'Event', {}, [
        'Attendee',
        'Email',
        'Employer',
      ]),
    ).toBe(true);
    expect(s.shares[0].columns).toEqual(['Employer']);
  });
});
