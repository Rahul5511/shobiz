import { TestBed } from '@angular/core/testing';
import { WorkspaceService } from './workspace.service';
import { AuthService } from '../../../core/services/login/platform-admin-session';
import { RoleReportsComponent } from '../../../features/reports-and-tracking/reports-and-tracking';
import { normalizeRoleScopes, roleScopeRows } from '../../../core/permissions/role-scopes';

describe('Approved Platform Admin review workflows', () => {
  let s: WorkspaceService;
  const auth = {
    session: { name: 'Platform Admin', email: 'superadmin@demo.local', role: 'Super User' },
    users: [
      { name: 'Account Manager', email: 'accountmanager@demo.local', roles: ['Account Manager'] },
      { name: 'CS Manager', email: 'csmanager@demo.local', roles: ['Client Servicing Manager'] },
    ],
    upsertDemoUser: vi.fn(),
    renameRole: vi.fn(),
    logout: vi.fn(),
  };
  beforeEach(() => {
    localStorage.clear();
    auth.upsertDemoUser.mockReset();
    auth.logout.mockReset();
    TestBed.configureTestingModule({
      providers: [WorkspaceService, { provide: AuthService, useValue: auth }],
    });
    s = TestBed.inject(WorkspaceService);
  });
  afterEach(() => vi.restoreAllMocks());
  it('starts a new client with only India selected and requires an explicit portal access choice', () => {
    s.openTask('Clients');
    for (const field of s.fields(s.wizard.flow)) {
      const value = s.wizard.values[field.label];
      expect(value).toEqual(field.label === 'Country' ? 'India' : Array.isArray(value) ? [] : '');
    }
    s.wizard.step = s.wizard.flow.steps.findIndex((step: any) =>
      step.fields.some((field: any) => field.label === 'Give Portal Access'),
    );
    s.wizard.values['Primary Contact'] = 'New contact';
    s.wizard.values.Designation = 'Manager';
    s.wizard.values['Phone 1'] = '+91 9000000000';
    s.wizard.values.Email = 'contact@example.com';
    for (const value of ['', 'Maybe']) {
      s.wizard.values['Give Portal Access'] = value;
      expect(s.valid()).toBe(false);
      expect(s.error).toBe('Choose Yes or No for Give Portal Access.');
    }
    for (const value of ['Yes', 'No']) {
      s.wizard.values['Give Portal Access'] = value;
      expect(s.valid()).toBe(true);
    }
  });
  it('restores branding and the legacy postal value as PIN Code without losing either on save', () => {
    const row = s.rows.Clients[0];
    s.openTask('Clients', row);
    expect(s.wizard.flow.steps.map((step: any) => step.label)).toContain('Branding & Address');
    expect(s.wizard.values['PIN Code']).toBe(row.details['Postal code']);
    s.wizard.values['PIN Code'] = '400001';
    s.wizard.values['Client logo preview'] = 'data:image/png;base64,example';
    fill();
    s.save();
    expect(s.error).toBe('');
    const saved = s.rows.Clients.find((record: any) => record.id === row.id);
    expect(saved.details['PIN Code']).toBe('400001');
    expect(saved.details['Postal code']).toBe('400001');
    s.openTask('Clients', saved);
    expect(s.wizard.values['Client logo preview']).toBe('data:image/png;base64,example');
  });
  it('preserves legacy organisation values while omitting removed fields from onboarding', () => {
    s.openTask('Admin');
    expect(s.wizard.flow.steps.map((step: any) => step.label)).toEqual([
      'Identity',
      'Review',
    ]);
    s.wizard.values.Name = 'Organisation user';
    s.wizard.values.Email = 'organisation@example.com';
    s.wizard.values.Roles = 'DB Head';
    expect(s.fields(s.wizard.flow).map((field: any) => field.label)).not.toContain('Department');
    s.wizard.values.Department = 'Database';
    s.wizard.values['Employee code'] = 'EMP-NEW';
    s.wizard.values['Reporting manager'] = 'Manager';
    s.save();
    expect(s.error).toBe('');
    s.openTask('Admin', s.userRow('organisation@example.com'));
    expect(s.wizard.values.Department).toBe('Database');
    expect(s.wizard.values['Employee code']).toBe('EMP-NEW');
    expect(s.wizard.values['Reporting manager']).toBe('Manager');
    expect(s.fields(s.wizard.flow).filter((field: any) => field.label === 'Client')).toHaveLength(
      0,
    );
  });
  it('creates events while keeping standalone Role Reports paused', () => {
    const count = s.rows.Events.length;
    s.openTask('Events');
    s.wizard.values['Event Name'] = 'Created follow-up event';
    fill();
    s.wizard.values['Public registration path'] = '/created-follow-up';
    s.save();
    expect(s.error).toBe('');
    expect(s.rows.Events).toHaveLength(count + 1);
    s.openRoleReports();
    expect(s.key).toBe('Reports');
    expect(s.view).toBe('reports');
    expect(s.m.entities.RoleBuilder.label).toBe('Role & Permission');
  });
  it('starts Create Event with only Single City and India selected', () => {
    s.openTask('Events');
    for (const field of s.fields(s.wizard.flow)) {
      const value = s.wizard.values[field.label];
      if (field.label === 'City details') continue;
      expect(value).toEqual(
        field.label === 'Event Type' ? 'Single City' : Array.isArray(value) ? [] : '',
      );
    }
    expect(s.wizard.values['City details']).toEqual([
      {
        country: 'India',
        state: '',
        city: '',
        stage: '',
        status: '',
        start: '',
        end: '',
        pax: '',
        venue: '',
        dbRequired: '',
        responseRequired: '',
        checkInRequired: '',
      },
    ]);
    s.next();
    expect(s.wizard.step).toBe(0);
    expect(s.error).toContain('Client is required');
  });
  it('saves creation remarks as the first requirement entry and does not add entries when editing remarks', () => {
    s.openTask('Events');
    s.wizard.values['Event Name'] = 'Initial requirements event';
    s.wizard.values.Remarks = '  Initial client brief  ';
    fill();
    s.save();
    expect(s.error).toBe('');
    const event = s.rows.Events.find((row: any) => row.values[0] === 'Initial requirements event');
    expect(event.details['Client Requirements Log']).toEqual([
      {
        remarks: 'Initial client brief',
        author: 'Platform Admin',
        at: event.created,
        city: '',
        files: [],
      },
    ]);
    s.openTask('Events', event);
    s.wizard.values.Remarks = 'Edited event remarks';
    s.save();
    expect(s.error).toBe('');
    expect(event.details['Client Requirements Log']).toHaveLength(1);
    expect(event.details['Client Requirements Log'][0].remarks).toBe('Initial client brief');
    const restored = TestBed.runInInjectionContext(() => new WorkspaceService());
    expect(
      restored.rows.Events.find((row: any) => row.id === event.id).details[
        'Client Requirements Log'
      ],
    ).toEqual(event.details['Client Requirements Log']);
  });
  it('does not create an empty requirement entry or leave initial remarks behind after a failed event save', () => {
    s.openTask('Events');
    s.wizard.values['Event Name'] = 'No remarks event';
    fill();
    s.save();
    expect(s.error).toBe('');
    expect(
      s.rows.Events.find((row: any) => row.values[0] === 'No remarks event').details[
        'Client Requirements Log'
      ],
    ).toEqual([]);
    s.openTask('Events');
    s.wizard.values['Event Name'] = 'Failed event';
    s.wizard.values.Remarks = 'Must not persist';
    fill();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    s.save();
    expect(s.rows.Events.some((row: any) => row.values[0] === 'Failed event')).toBe(false);
    expect(s.error).toContain('storage');
  });
  it('copies settings when switching to Multi City without changing the existing city', () => {
    s.openTask('Events');
    const first = s.wizard.values['City details'][0];
    Object.assign(first, {
      state: 'Maharashtra',
      city: 'Mumbai',
      stage: 'Confirmed',
      status: 'On Hold',
      dbRequired: 'Yes',
      responseRequired: 'No',
      checkInRequired: 'Yes',
      start: '2026-12-10',
      pax: 50,
      venue: 'Venue A',
    });
    s.setField({ label: 'Event Type' }, 'Multi City');
    expect(s.wizard.values['City details'][1]).toMatchObject({
      country: 'India',
      state: '',
      city: '',
      stage: 'Confirmed',
      status: 'On Hold',
      dbRequired: 'Yes',
      responseRequired: 'No',
      checkInRequired: 'Yes',
      start: '',
      end: '',
      pax: '',
      venue: '',
    });
    expect(first.city).toBe('Mumbai');
    expect(first.start).toBe('2026-12-10');
  });
  it('suggests saved executives and rejects duplicate executive emails during event creation', () => {
    s.rows.Events[0].details['Executive details'] = [
      { name: 'Saved executive', email: 'executive@example.com' },
    ];
    expect(s.findExecutive('executive@example.com')).toEqual({
      name: 'Saved executive',
      email: 'executive@example.com',
    });
    expect(s.findExecutive('Saved executive')?.email).toBe('executive@example.com');
    s.openTask('Events');
    fill();
    s.wizard.values['Executive details'] = [
      { name: 'Saved executive', email: 'executive@example.com' },
      { name: 'Same executive', email: ' EXECUTIVE@example.com ' },
    ];
    s.save();
    expect(s.error).toBe('This executive has already been added to the event.');
    s.wizard.values['Executive details'][1] = {
      name: 'New executive',
      email: 'new-executive@example.com',
    };
    s.save();
    expect(s.error).toBe('');
    expect(s.findExecutive('new-executive@example.com')?.name).toBe('New executive');
  });
  it('preserves entered event draft values and saved event values instead of reapplying create defaults', () => {
    s.openTask('Events');
    s.wizard.values['Event Name'] = 'Draft event';
    s.wizard.values['Event Format'] = 'Virtual';
    Object.assign(s.wizard.values['City details'][0], {
      country: 'United Arab Emirates',
      status: 'On Hold',
      dbRequired: 'No',
    });
    const expected = structuredClone(s.wizard.values);
    s.saveDraft();
    s.cancel();
    s.openTask('Events');
    expect(s.wizard.values).toMatchObject(expected);
    s.cancel();
    const row = s.rows.Events[0];
    s.openTask('Events', row);
    expect(s.wizard.values.Client).toBe(row.details.Client);
    expect(s.wizard.values['Event Format']).toBe(row.details['Event Format']);
    expect(s.wizard.values['City details']).toEqual(row.details['City details']);
  });
  function fill() {
    for (const field of s.fields(s.wizard.flow)) {
      if (!field.required || s.wizard.values[field.label]?.length) continue;
      const options = s.options(field);
      const value = options[0] || (field.kind === 'email' ? 'new@example.com' : 'Example');
      s.setField(field, field.multi ? [value] : value);
    }
    if (s.wizard.key === 'Clients') {
      for (const [index, person] of (s.wizard.values['CS Manager details'] || []).entries()) {
        person.Email ||= 'legacy-manager-' + index + '@example.com';
      }
    }
    if (s.wizard.key === 'Events') {
      const cities = s.wizard.values['City details'];
      for (const [i, city] of cities.entries())
        Object.assign(city, {
          country: 'India',
          state: 'Maharashtra',
          city: i === 0 ? 'Mumbai' : 'Pune',
          stage: 'Confirmed',
          status: 'Upcoming',
          dbRequired: 'Yes',
          responseRequired: 'No',
          checkInRequired: 'No',
        });
      s.wizard.values['Contact details'] = [
        {
          name: 'Meera Rao',
          email: 'meera@example.com',
          designation: 'Manager',
          phone1: '',
          phone2: '',
          portalAccess: 'Yes',
          extra: [],
        },
      ];
    }
  }
  function create(email = 'new@example.com', roles = ['DB Head']) {
    s.openTask('Admin');
    s.setField({ label: 'Name' }, 'New User');
    s.setField({ label: 'Email' }, email);
    s.setField({ label: 'Roles' }, roles);
    s.save();
  }
  it('keeps only approved access changes and the seven report catalogues', () => {
    expect(s.can('Events')).toBe(true);
    expect(s.canCreate('Events')).toBe(true);
    expect(s.can('Requirements')).toBe(true);
    expect(s.can('RolePermissions')).toBe(false);
    for (const key of ['RegApproval', 'AttendanceCheckin', 'Reports', 'Assignment']) {
      s.openTask(key);
      expect(s.wizard).toBeNull();
      expect(s.error).toContain('cannot perform');
    }
    expect(s.m.masters).toHaveLength(11);
    expect(s.menus.map((group) => group.title)).toEqual([
      'Clients',
      'Events',
      'Reports',
      'Manage Access',
      'Master Data',
    ]);
    const reports = TestBed.runInInjectionContext(() => new RoleReportsComponent());
    expect(reports.catalog).toHaveLength(7);
  });
  it('creates a user and its access atomically and prepares an invitation without sending', () => {
    const count = s.rows.Admin.length;
    create();
    expect(s.error).toBe('');
    expect(s.rows.Admin).toHaveLength(count + 1);
    const row = s.userRow('new@example.com');
    expect(row.values[0]).toBe('New User');
    expect(row.values[4]).toBe('Active');
    expect(row.details.Roles).toEqual(['DB Head']);
    expect(row.addedBy).toBe(auth.session.email);
    expect(s.invitations[0].status).toBe('Prepared locally - not sent');
    expect(auth.upsertDemoUser).toHaveBeenCalledWith(
      'new@example.com',
      'New User',
      ['DB Head'],
      'Email & Password',
      'Active',
    );
  });
  it('replaces the role for an existing email without duplicating or renaming that user', () => {
    create();
    const count = s.rows.Admin.length;
    s.openTask('Admin');
    s.setField({ label: 'Email' }, ' NEW@EXAMPLE.COM ');
    s.setField({ label: 'Roles' }, ['Account Manager']);
    s.save();
    expect(s.error).toBe('');
    expect(s.rows.Admin).toHaveLength(count);
    expect(s.userRow('new@example.com').values[0]).toBe('New User');
    expect(s.userRow('new@example.com').details.Roles).toEqual(['Account Manager']);
  });
  it('preselects one saved role and replaces it when editing', () => {
    create();
    s.openTask('Admin', s.userRow('new@example.com'));
    expect(s.wizard.values.Roles).toBe('DB Head');
    s.setField({ label: 'Roles' }, 'Account Manager');
    s.save();
    expect(s.error).toBe('');
    const row = s.userRow('new@example.com');
    expect(row.details.Roles).toEqual(['Account Manager']);
    expect(row.details['Access assignment'].Roles).toEqual(['Account Manager']);
    expect(row.values[0]).toBe('New User');
  });
  it('rejects missing and tampered multiple roles without saving', () => {
    for (const roles of ['', ['DB Head', 'Account Manager']]) {
      s.openTask('Admin');
      s.wizard.values.Name = 'Invalid roles';
      s.wizard.values.Email = 'invalid-roles@example.com';
      s.wizard.values.Roles = roles;
      s.save();
      expect(s.invalidField).toBe('Roles');
      expect(s.error).toContain('exactly one role');
      expect(s.userRow('invalid-roles@example.com')).toBeUndefined();
    }
    expect(auth.upsertDemoUser).not.toHaveBeenCalled();
  });
  it('requires an explicit selection for legacy multiple roles and restores singleton drafts', () => {
    create();
    const row = s.userRow('new@example.com');
    row.details.Roles = ['DB Head', 'Account Manager'];
    s.openTask('Admin', row);
    expect(s.wizard.values.Roles).toBe('');
    expect(row.details.Roles).toEqual(['DB Head', 'Account Manager']);
    s.wizard.values.Roles = ['Account Manager'];
    s.saveDraft();
    s.cancel();
    s.openTask('Admin', row);
    expect(s.wizard.values.Roles).toBe('Account Manager');
    s.save();
    expect(s.error).toBe('');
    expect(s.userRow('new@example.com').details.Roles).toEqual(['Account Manager']);
  });
  it('keeps a disabled account disabled when its role is replaced', () => {
    create();
    s.userRow('new@example.com').values[4] = 'Disabled';
    s.openTask('Admin');
    s.setField({ label: 'Email' }, 'new@example.com');
    s.setField({ label: 'Roles' }, ['Account Manager']);
    s.save();
    expect(s.userRow('new@example.com').values[4]).toBe('Disabled');
  });
  it('creates a user without client, event or city assignment data', () => {
    s.openTask('Admin');
    s.setField({ label: 'Name' }, 'Independent assignments');
    s.setField({ label: 'Email' }, 'independent@example.com');
    s.setField({ label: 'Roles' }, 'DB Head');
    expect(s.fields(s.wizard.flow).some((field: any) => field.label === 'Client')).toBe(false);
    s.setField({ label: 'Event' }, ['Northstar Roadshow']);
    s.setField({ label: 'City' }, ['Mumbai']);
    s.save();
    expect(s.error).toBe('');
    const saved = s.userRow('independent@example.com');
    expect(saved.details).not.toHaveProperty('Client');
    expect(saved.details['Access assignment']).not.toHaveProperty('Client');
    for (const field of ['Client', 'Event', 'City']) {
      expect(saved.details).not.toHaveProperty(field);
      expect(saved.details['Access assignment']).not.toHaveProperty(field);
    }
  });
  it('preserves existing client, event and city assignments on edits and role scope changes', () => {
    create();
    const user = s.userRow('new@example.com');
    user.details.Client = 'Northstar Technologies';
    user.details['Access assignment'] = {
      Client: 'Northstar Technologies', Event: ['Northstar Roadshow'], City: ['Mumbai'],
    };
    user.details.Event = ['Northstar Roadshow'];
    user.details.City = ['Mumbai'];
    const clients = JSON.stringify(s.rows.Clients);
    const contacts = JSON.stringify(s.rows.Contacts);
    for (const role of ['DB Head', 'Super User', 'Telecaller']) {
      s.openTask('Admin', s.userRow('new@example.com'));
      expect(s.wizard.values).not.toHaveProperty('Client');
      expect(s.wizard.values).not.toHaveProperty('Access assignment');
      s.setField({ label: 'Name' }, 'Updated name');
      s.setField({ label: 'Roles' }, role);
      // Neither stale drafts nor injected input may update client relationships.
      s.wizard.values.Client = 'CloudWorks';
      s.wizard.values.Event = ['Unwanted event'];
      s.wizard.values.City = ['Unwanted city'];
      s.wizard.values['Access assignment'] = { Client: 'CloudWorks', Event: [], City: [] };
      s.save();
      expect(s.error).toBe('');
      const saved = s.userRow('new@example.com');
      expect(saved.details.Client).toBe('Northstar Technologies');
      expect(saved.details.Event).toEqual(['Northstar Roadshow']);
      expect(saved.details.City).toEqual(['Mumbai']);
      expect(saved.details['Access assignment']).toMatchObject({
        Client: 'Northstar Technologies', Event: ['Northstar Roadshow'], City: ['Mumbai'],
      });
      expect(JSON.stringify(s.rows.Clients)).toBe(clients);
      expect(JSON.stringify(s.rows.Contacts)).toBe(contacts);
    }
  });
  it('ignores client assignment input from restored drafts and an existing-email create', () => {
    create();
    const user = s.userRow('new@example.com');
    user.details.Client = 'Northstar Technologies';
    user.details['Access assignment'].Client = 'Northstar Technologies';
    s.openTask('Admin');
    s.setField({ label: 'Email' }, 'new@example.com');
    s.setField({ label: 'Roles' }, 'Account Manager');
    s.wizard.values.Client = 'CloudWorks';
    s.saveDraft();
    s.cancel();
    s.openTask('Admin');
    expect(s.wizard.values).not.toHaveProperty('Client');
    s.save();
    expect(s.error).toBe('');
    expect(s.userRow('new@example.com').details.Client).toBe('Northstar Technologies');
    expect(s.userRow('new@example.com').details['Access assignment'].Client).toBe('Northstar Technologies');
  });
  it('validates the new identity section and restores legacy drafts without restoring removed fields', () => {
    s.openTask('Admin');
    s.next();
    expect(s.wizard.step).toBe(0);
    expect(s.error).toContain('Name');
    s.wizard.values.Name = 'Draft';
    s.saveDraft();
    s.cancel();
    s.openTask('Admin');
    expect(s.wizard.values.Name).toBe('Draft');
    const labels = s.fields(s.wizard.flow).map((field: { label: string }) => field.label);
    expect(labels).toContain('Roles');
    for (const removed of ['Middle name', 'Display name', 'Profile picture'])
      expect(labels).not.toContain(removed);
  });
  it('keeps removed client fields in stored records while omitting them from forms and review', () => {
    const row = s.rows.Clients[0],
      website = row.details.Website;
    s.openTask('Clients', row);
    expect(s.fields(s.wizard.flow).map((field: { label: string }) => field.label)).not.toContain(
      'Website',
    );
    fill();
    s.save();
    expect(s.error).toBe('');
    expect(s.rows.Clients.find((r: { id: string }) => r.id === row.id).details.Website).toBe(
      website,
    );
  });
  it('supports Multi City creation and editing with the list projection', () => {
    const count = s.rows.Events.length;
    s.openTask('Events');
    s.setField({ label: 'Event Name' }, 'Review event');
    s.setField({ label: 'Event Type' }, 'Multi City');
    fill();
    s.wizard.values['Public registration path'] = '/review/event/registration';
    s.save();
    expect(s.error).toBe('');
    s.nav('Events');
    const event = s.rows.Events.find((r: { values: string[] }) => r.values[0] === 'Review event');
    expect(event).toBeTruthy();
    expect(s.rows.Events.length).toBe(count + 1);
    expect(Array.isArray(event.details.City)).toBe(true);
    expect(event.details['City details']).toHaveLength(2);
    expect(s.rows.DRF.filter((row: any) => row.details?.Event === 'Review event')).toHaveLength(2);
    s.openTask('Events', event);
    expect(s.wizard.flow.steps.map((step: any) => step.label)).toEqual([
      'Event details',
      'Cities and schedule',
      'People and remarks',
      'Registration and branding',
    ]);
    expect(s.wizard.values['Contact details'][0].portalAccess).toBe('Yes');
    expect(s.wizard.values['City details'][1].city).toBe('Pune');
    s.save();
    expect(s.error).toBe('');
    expect(s.rows.DRF.filter((row: any) => row.details?.Event === 'Review event')).toHaveLength(2);
    expect(s.fields(s.m.flows.Events).map((field: { label: string }) => field.label)).not.toContain(
      'Capacity',
    );
  });
  it('requires distinct cities, an Others description and per-contact portal decisions', () => {
    s.openTask('Events');
    s.wizard.values['Event Name'] = 'Validation example';
    fill();
    s.setField({ label: 'Target Audience' }, ['Prospects', 'Others']);
    s.save();
    expect(s.error).toContain('other target audience');
    s.wizard.values['Other Target Audience'] = 'Community';
    s.setField({ label: 'Event Type' }, 'Multi City');
    s.wizard.values['City details'].pop();
    s.save();
    expect(s.error).toContain('at least two');
    s.setField({ label: 'Event Type' }, 'Multi City');
    fill();
    s.wizard.values['Contact details'][0].portalAccess = '';
    s.save();
    expect(s.error).toContain('portal access');
  });
  it('locks the system role and edits custom grants from the role itself', () => {
    const system = s.rows.RoleBuilder.find((r: { locked?: boolean }) => r.locked);
    s.editRecord(system);
    expect(s.wizard).toBeNull();
    s.openTask('RoleBuilder');
    s.setField({ label: 'Module scopes' }, normalizeRoleScopes({}));
    s.setField({ label: 'Role Name' }, 'Review role');
    s.grant(s.m.permissions[0].code, true);
    s.save();
    expect(s.error).toBe('');
    const row = s.rows.RoleBuilder.find((r: { values: string[] }) => r.values[0] === 'Review role');
    s.nav('RoleBuilder');
    s.editRecord(row);
    s.grant(s.m.permissions[0].code, false);
    s.save();
    expect(s.rows.RoleBuilder.find((r: { id: string }) => r.id === row.id).grants).toEqual([]);
    s.openTask('RoleBuilder');
    s.setField({ label: 'Module scopes' }, normalizeRoleScopes({}));
    s.setField({ label: 'Role Name' }, ' review ROLE ');
    s.save();
    expect(s.error).toContain('already exists');
  });
  it('requires explicit scopes on new roles and preserves incomplete drafts', () => {
    s.openTask('RoleBuilder');
    s.setField({ label: 'Role Name' }, 'Explicit scopes');
    expect(s.wizard.values['Module scopes']).toEqual({});
    s.save();
    expect(s.error).toContain('Choose All, Assigned or Own');
    expect(s.rows.RoleBuilder.some((row: any) => row.values[0] === 'Explicit scopes')).toBe(false);
    s.saveDraft();
    s.cancel();
    s.openTask('RoleBuilder');
    expect(s.wizard.values['Module scopes']).toEqual({});
  });
  it('preserves module scopes through draft restore, review, save, reload and edit', () => {
    s.openTask('RoleBuilder');
    s.setField({ label: 'Module scopes' }, normalizeRoleScopes({}));
    s.setField({ label: 'Role Name' }, 'Scoped review role');
    s.grant('drf.read', true);
    const scopes = { ...normalizeRoleScopes({}), Clients: 'All', Events: 'Own' };
    s.setField({ label: 'Module scopes' }, scopes);
    s.saveDraft();
    s.cancel();
    s.openTask('RoleBuilder');
    expect(s.wizard.values['Module scopes']).toEqual(scopes);
    expect(s.moduleScopeRows(scopes)).toContainEqual(['Calling work (own records)', 'Own']);
    expect(s.moduleScopeRows(scopes)).toContainEqual(['Master Database', 'All']);
    s.save();
    expect(s.error).toBe('');
    const restored = TestBed.runInInjectionContext(() => new WorkspaceService());
    const row = restored.rows.RoleBuilder.find(
      (row: any) => row.values[0] === 'Scoped review role',
    );
    expect(row.values[3]).toBe('All / Assigned / Own');
    expect(row.grants).toEqual(['drf.read']);
    restored.openTask('RoleBuilder', row);
    expect(restored.wizard.values['Module scopes']).toEqual(scopes);
  });
  it('restores legacy Can add drafts into Permissions without losing selected roles', () => {
    s.openTask('RoleBuilder');
    s.toggleCanAdd('Super User', true);
    s.saveDraft();
    const draft = s.drafts[s.draftKey()];
    draft.flow = structuredClone(draft.flow);
    const review = draft.flow.steps.pop();
    draft.flow.steps.push({ label: 'Can add', fields: [] }, review);
    draft.step = draft.flow.steps.length - 2;
    draft.visited = draft.step;
    s.cancel();
    s.openTask('RoleBuilder');
    expect(s.step.label).toBe('Permissions');
    expect(s.wizard.flow.steps[s.wizard.visited].label).toBe('Permissions');
    expect(s.wizard.values['Can add']).toEqual(['Super User']);
  });
  it('rejects invalid module scopes and rolls saved scopes back if storage fails', () => {
    const row = s.rows.RoleBuilder.find((role: any) => !role.locked);
    const before = JSON.stringify(row);
    s.openTask('RoleBuilder', row);
    s.wizard.values['Module scopes'].Events = 'Invalid';
    s.save();
    expect(s.error).toContain('All, Assigned or Own');
    expect(JSON.stringify(row)).toBe(before);
    s.wizard.values['Module scopes'].Events = 'All';
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    s.save();
    expect(s.error).toContain('storage');
    expect(JSON.stringify(s.rows.RoleBuilder.find((role: any) => role.id === row.id))).toBe(before);
    expect(s.wizard.values['Module scopes'].Events).toBe('All');
  });
  it('uses configured custom-role scopes for user scope summaries and assignment visibility', () => {
    s.openTask('RoleBuilder');
    s.setField({ label: 'Module scopes' }, normalizeRoleScopes({}));
    s.setField({ label: 'Role Name' }, 'All scope reviewer');
    s.setField({ label: 'Module scopes' }, normalizeRoleScopes({}, 'All'));
    s.save();
    expect(s.hasAssignedUserScope(['All scope reviewer'])).toBe(false);
    create('all-scope@example.com', ['All scope reviewer']);
    expect(s.userScope(s.userRow('all-scope@example.com'))).toBe('All');
    const role = s.rows.RoleBuilder.find((role: any) => role.values[0] === 'All scope reviewer');
    s.openTask('RoleBuilder', role);
    s.wizard.values['Module scopes'].Database = 'Assigned';
    s.save();
    expect(s.hasAssignedUserScope(['All scope reviewer'])).toBe(true);
    expect(s.userScope(s.userRow('all-scope@example.com'))).toBe('All / Assigned');
    expect(roleScopeRows({})).toContainEqual(['Suppression and flag overrides', 'All']);
  });
  it('protects the last active Platform Admin from disabling or losing its role', () => {
    const admin = s.userRow(auth.session.email);
    s.beginDisable(admin);
    expect(s.disableTarget).toBeNull();
    expect(s.error).toContain('last active');
    s.openTask('Admin', admin);
    s.setField({ label: 'Roles' }, ['Account Manager']);
    s.save();
    expect(s.error).toContain('must remain active');
  });
  it('preserves assigned users when renaming a custom role and rejects built-in role names', () => {
    s.openTask('RoleBuilder');
    s.setField({ label: 'Module scopes' }, normalizeRoleScopes({}));
    s.setField({ label: 'Role Name' }, 'Review role');
    s.save();
    create('custom@example.com', ['Review role']);
    const user = s.userRow('custom@example.com');
    user.values[4] = 'Disabled';
    const role = s.rows.RoleBuilder.find((row: any) => row.values[0] === 'Review role');
    s.openTask('RoleBuilder', role);
    s.setField({ label: 'Role Name' }, 'Updated review role');
    s.save();
    expect(s.error).toBe('');
    expect(s.userRow('custom@example.com').details.Roles).toEqual(['Updated review role']);
    expect(s.userRow('custom@example.com').values[4]).toBe('Disabled');
    expect(auth.renameRole).toHaveBeenCalledWith('Review role', 'Updated review role');
    s.openTask('RoleBuilder');
    s.setField({ label: 'Module scopes' }, normalizeRoleScopes({}));
    s.setField({ label: 'Role Name' }, 'Account Manager');
    s.save();
    expect(s.error).toContain('already exists');
  });
  it('transfers mixed work and requires a separate disable confirmation', () => {
    create();
    const user = s.userRow('new@example.com');
    const manager = s.rows.Admin.find(
      (row: any) => row.values[4] === 'Active' && row.details.Roles.includes('Account Manager'),
    );
    create('caller@example.com', ['Telecaller']);
    const caller = s.userRow('caller@example.com');
    caller.values[0] = 'Caller successor';
    s.rows.Clients[0].details['Account Manager'] = 'New User';
    s.regs[0].telecaller = 'New User';
    s.beginDisable(user);
    const client = s.disableAssignments.find((item) => item.kind === 'Client')!;
    const calling = s.disableAssignments.find((item) => item.kind === 'Calling')!;
    expect(s.successorsFor(calling).some((row) => row.id === manager.id)).toBe(false);
    s.openWorkTransfer();
    expect(s.transferSelectedWork({ [client.id]: manager.id, [calling.id]: caller.id })).toBe(true);
    expect(s.userRow('new@example.com').values[4]).toBe('Active');
    s.beginDisable(s.userRow('new@example.com'));
    expect(s.disableAssignments).toEqual([]);
    s.confirmDisable();
    expect(s.error).toBe('');
    expect(s.userRow('new@example.com').values[4]).toBe('Disabled');
    expect(s.rows.Clients[0].details['Account Manager']).toBe(manager.values[0]);
    expect(s.regs[0].telecaller).toBe(caller.values[0]);
  });
  it('blocks disable without detaching or flagging incomplete work', () => {
    create();
    s.regs[0].telecaller = 'New User';
    s.beginDisable(s.userRow('new@example.com'));
    s.confirmDisable();
    expect(s.error).toContain('Transfer all active work');
    expect(s.userRow('new@example.com').values[4]).toBe('Active');
    expect(s.pendingAssignments).toEqual([]);
    expect(s.regs[0].telecaller).toBe('New User');
    s.disableTarget = null;
    s.beginDisable(s.userRow('new@example.com'));
    expect(s.disableAssignments.some(item => item.kind === 'Calling')).toBe(true);
  });
  it('does not commit user creation or invitation if browser persistence fails', () => {
    const count = s.rows.Admin.length;
    s.openTask('Admin');
    s.wizard.values.Name = 'Failed user';
    s.wizard.values.Email = 'failure@example.com';
    s.wizard.values.Roles = 'DB Head';
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    s.save();
    expect(s.rows.Admin).toHaveLength(count);
    expect(s.invitations).toHaveLength(0);
    expect(auth.upsertDemoUser).not.toHaveBeenCalled();
    expect(s.wizard).not.toBeNull();
    expect(s.error).toContain('storage');
  });
  it('rolls back workspace changes if the account adapter cannot save', () => {
    const count = s.rows.Admin.length;
    auth.upsertDemoUser.mockImplementation(() => {
      throw new Error('quota');
    });
    create();
    expect(s.rows.Admin).toHaveLength(count);
    expect(s.invitations).toHaveLength(0);
    expect(s.wizard).not.toBeNull();
    expect(s.error).toContain('not applied');
  });
  it('uses active locations and shows attendee names while keeping user-list emails masked', () => {
    const country = s.rows.Countries.find(
      (row: { values: string[] }) => row.values[4] === 'Active',
    );
    const name = country.details['Country name'];
    expect(s.locationOptions('Country', {})).toContain(name);
    s.nav('Countries');
    s.toggle(country);
    expect(s.locationOptions('Country', {})).not.toContain(name);
    s.nav('Reports');
    expect(s.reportRows.some((row) => row[1] === 'Restricted')).toBe(false);
    s.nav('Admin');
    expect(s.listRows[0].values[1]).toContain('***@');
    expect(s.rows.Admin[0].values[1]).not.toContain('***');
  });
  it('preserves invalid-date/no-results report states and logs prepared sharing only', () => {
    const report = TestBed.runInInjectionContext(() => new RoleReportsComponent());
    report.filters.update((value) => ({ ...value, from: '2026-11-30', to: '2026-11-01' }));
    expect(report.invalidRange()).toBe(true);
    expect(report.filtered()).toEqual([]);
    report.filters.update((value) => ({
      ...value,
      from: '',
      to: '',
      search: 'no-matching-record-123',
    }));
    expect(report.groups()).toEqual([]);
    expect(s.prepareShare('Report', 'bad-email', 'scope', {}, [])).toBe(false);
    expect(s.prepareShare('Report', 'contact@example.com', 'one client', {}, ['Name'])).toBe(true);
    expect(s.shares[0].status).toBe('Prepared locally - not sent');
  });
  it('restores a draft from the removed roles step into Identity without losing its role', () => {
    s.openTask('Admin');
    s.wizard.values.Name = 'Draft User';
    s.wizard.values.Email = 'draft-user@example.com';
    s.wizard.values.Roles = 'DB Head';
    s.wizard.flow.steps = [
      { label: 'Identity', fields: [] },
      { label: 'Roles & Assignment', fields: [] },
      { label: 'Review', fields: [] },
    ];
    s.wizard.step = 1;
    s.wizard.visited = 1;
    s.saveDraft();
    s.cancel();
    s.openTask('Admin');
    expect(s.step.label).toBe('Identity');
    expect(s.wizard.values.Roles).toBe('DB Head');
    expect(s.wizard.flow.steps.map((step: any) => step.label)).toEqual(['Identity', 'Review']);
  });
  it('migrates a legacy access-assignment draft to the combined user edit flow', () => {
    const user = s.rows.Admin[0];
    s.drafts['Super User|UserRoleGrant|new'] = {
      key: 'UserRoleGrant',
      values: {
        User: user.values[1],
        Email: user.values[1],
        Roles: ['Account Manager'],
        Event: 'Northstar Roadshow',
        City: ['Mumbai'],
        Country: 'India',
        State: 'Maharashtra',
      },
      step: 3,
      visited: 3,
    };
    s.persist();
    const restored = TestBed.runInInjectionContext(() => new WorkspaceService());
    restored.openTask('Admin', restored.userRow(user.values[1]));
    expect(restored.wizard.values.Name).toBe(user.values[0]);
    expect(restored.wizard.values.Event).toBeUndefined();
    expect(restored.wizard.values.City).toBeUndefined();
    expect(restored.wizard.flow.steps.map((step: { label: string }) => step.label)).toEqual([
      'Identity',
      'Review',
    ]);
    expect(restored.can('UserRoleGrant')).toBe(false);
  });
  it('restores an existing client and its omitted data after a failed edit save', () => {
    const before = JSON.stringify(s.rows.Clients[0]);
    s.openTask('Clients', s.rows.Clients[0]);
    s.wizard.values['Company Name'] = 'Changed name';
    fill();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    s.save();
    expect(JSON.stringify(s.rows.Clients[0])).toBe(before);
    expect(s.wizard).not.toBeNull();
    expect(s.error).toContain('storage');
  });
  it('validates added client contacts and keeps prepared manager notifications local', () => {
    s.openTask('Clients', s.rows.Clients[0]);
    s.wizard.values['Secondary contacts'] = [
      { Name: 'Contact', Email: 'bad', 'Phone 1': '9000000000', 'Give Portal Access': 'No' },
    ];
    s.wizard.step = s.wizard.flow.steps.findIndex(
      (step: { label: string }) => step.label === 'Client Representatives',
    );
    expect(s.valid()).toBe(false);
    s.wizard.values['Secondary contacts'][0].Email = 'contact@example.com';
    s.wizard.values['CS Manager details'] = [{ Name: 'New manager', Email: 'manager@example.com' }];
    fill();
    s.save();
    expect(s.error).toBe('');
    expect(s.preparedNotifications[0]).toMatchObject({
      email: 'manager@example.com',
      status: 'Prepared locally - not sent',
    });
    expect(auth.upsertDemoUser).not.toHaveBeenCalled();
  });
  it('requires primary contact name, designation, email and Phone 1', () => {
    s.openTask('Clients', s.rows.Clients[0]);
    s.wizard.step = s.wizard.flow.steps.findIndex(
      (step: any) => step.label === 'Client Representatives',
    );
    for (const label of ['Primary Contact', 'Designation', 'Email', 'Phone 1']) {
      const previous = s.wizard.values[label];
      s.wizard.values[label] = '   ';
      expect(s.valid()).toBe(false);
      expect(s.error).toBe(label + ' is required.');
      s.wizard.values[label] = previous;
    }
    s.wizard.values['Phone 2'] = '';
    expect(s.valid()).toBe(true);
  });
  it('combines existing and new CS Managers, validates entries and restores them after saving', () => {
    s.openTask('Clients', s.rows.Clients[0]);
    s.wizard.values['CS Manager details'] = [];
    s.wizard.step = s.wizard.flow.steps.findIndex((step: any) => step.label === 'Team Assignment');
    const field = s.step.fields.find((field: any) => field.kind === 'managers');
    expect(s.step.fields.map((field: any) => field.label)).toEqual([
      'Account Manager',
      'CS Manager details',
    ]);
    s.addContact(field);
    s.selectCsManager(0, 'csmanager@demo.local');
    expect(s.wizard.values[field.label][0]).toEqual({
      Name: 'CS Manager',
      Email: 'csmanager@demo.local',
    });
    s.addContact(field);
    const added = s.wizard.values[field.label][1];
    added.Name = 'New manager';
    fill();
    added.Email = 'invalid';
    expect(s.valid()).toBe(false);
    added.Email = 'CSMANAGER@demo.local';
    expect(s.valid()).toBe(false);
    expect(s.error).toContain('already been added');
    added.Email = 'new-manager@example.com';
    expect(s.valid()).toBe(true);
    const id = s.wizard.row.id;
    s.save();
    expect(s.error).toBe('');
    const saved = s.rows.Clients.find((row: any) => row.id === id);
    expect(saved.details['CS Managers']).toEqual(['CS Manager']);
    expect(saved.details['Additional CS Managers']).toEqual([
      { Name: 'New manager', Email: 'new-manager@example.com' },
    ]);
    s.openTask('Clients', saved);
    expect(s.wizard.values[field.label]).toHaveLength(2);
    expect(s.csManagerOptions).toContainEqual({
      Name: 'New manager',
      Email: 'new-manager@example.com',
    });
    s.wizard.values[field.label] = [];
    s.save();
    expect(s.error).toBe('');
    expect(saved.details['CS Managers']).toEqual([]);
    expect(saved.details['Additional CS Managers']).toEqual([]);
  });
  it('loads both legacy manager sections into one list without mutating the saved client', () => {
    const row = s.rows.Clients[0];
    row.details['CS Managers'] = ['CS Manager'];
    row.details['Additional CS Managers'] = [{ Name: 'Other manager', Email: 'other@example.com' }];
    s.openTask('Clients', row);
    expect(s.wizard.values['CS Manager details']).toEqual([
      { Name: 'CS Manager', Email: 'csmanager@demo.local' },
      { Name: 'Other manager', Email: 'other@example.com' },
    ]);
    expect(row.details['CS Manager details']).toBeUndefined();
  });
  it('validates additional contacts and saves many contacts with optional email and designation', () => {
    const client = s.rows.Clients[0];
    s.openTask('Clients', client);
    s.wizard.step = s.wizard.flow.steps.findIndex(
      (step: any) => step.label === 'Client Representatives',
    );
    const field = s.step.fields.find((field: any) => field.kind === 'contacts');
    s.addContact(field);
    const contact = s.wizard.values[field.label][0];
    expect(s.valid()).toBe(false);
    expect(s.error).toContain('Name is required');
    contact.Name = 'Additional person';
    expect(s.valid()).toBe(false);
    expect(s.error).toContain('Phone 1 is required');
    contact['Phone 1'] = '9000000000';
    expect(s.valid()).toBe(false);
    expect(s.error).toContain('choose Yes or No');
    contact['Give Portal Access'] = 'No';
    expect(s.valid()).toBe(true);
    contact.Email = 'invalid';
    expect(s.valid()).toBe(false);
    expect(s.error).toContain('valid email');
    contact.Email = '';
    contact['Phone 2'] = '9000000001';
    for (let i = 1; i < 25; i++) {
      s.addContact(field);
      Object.assign(s.wizard.values[field.label][i], {
        Name: 'Person ' + i,
        'Phone 1': '9000000000',
        'Give Portal Access': i % 2 ? 'Yes' : 'No',
      });
    }
    const expected = structuredClone(s.wizard.values[field.label]);
    fill();
    s.save();
    expect(s.error).toBe('');
    s.openTask(
      'Clients',
      s.rows.Clients.find((row: any) => row.id === client.id),
    );
    expect(s.wizard.values[field.label]).toEqual(expected);
  });
  it('restores legacy secondary phone numbers without choosing portal access for the user', () => {
    const row = s.rows.Clients[0];
    row.details['Secondary contacts'] = [
      { Name: 'Legacy contact', Phone: '9000000000', Email: '' },
    ];
    s.openTask('Clients', row);
    expect(s.wizard.values['Secondary contacts'][0]).toMatchObject({
      'Phone 1': '9000000000',
      'Phone 2': '',
      'Give Portal Access': '',
    });
    expect(row.details['Secondary contacts'][0].Phone).toBe('9000000000');
  });
  it('does not retain a sharing preview when persistence fails', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(s.prepareShare('Report', 'contact@example.com', 'One client', {}, ['Name'])).toBe(false);
    expect(s.shares).toEqual([]);
  });
  it('omits all assignment controls and ignores assignment input for every role scope', () => {
    for (const role of ['DB Head', 'Event Executive', 'Super User', 'Telecaller']) {
      s.openTask('Admin');
      s.setField({ label: 'Roles' }, role);
      for (const field of ['Client', 'Event', 'City']) {
        expect(s.fieldVisible({ label: field })).toBe(false);
        s.setField({ label: field }, ['Unwanted assignment']);
        expect(s.wizard.values[field]).toBeUndefined();
      }
      expect(s.fields(s.wizard.flow).map((field: any) => field.label)).toEqual(['Name', 'Email', 'Roles']);
      expect(s.reviewSections.flatMap((section: any) => section.fields)
        .some((field: any) => ['Client', 'Event', 'City'].includes(field.label))).toBe(false);
    }
  });
  it('saves distinct city details and filters city DRF links', () => {
    s.openTask('Events');
    s.setField({ label: 'Event Name' }, 'City test');
    fill();
    s.setField({ label: 'Event Type' }, 'Multi City');
    s.setField({ label: 'City' }, ['Mumbai', 'Pune']);
    s.wizard.values['City details'][0] = {
      country: 'India',
      state: 'Maharashtra',
      dbRequired: 'Yes',
      responseRequired: 'No',
      checkInRequired: 'No',
      city: 'Mumbai',
      stage: 'Confirmed',
      status: 'Upcoming',
      start: '2026-12-01',
      end: '2026-12-02',
      pax: 40,
      venue: 'Mumbai Hall',
    };
    s.wizard.values['City details'][1] = {
      country: 'India',
      state: 'Maharashtra',
      dbRequired: 'Yes',
      responseRequired: 'No',
      checkInRequired: 'No',
      city: 'Pune',
      stage: 'Planning',
      status: 'Upcoming',
      start: '2026-12-04',
      end: '2026-12-05',
      pax: 70,
      venue: 'Pune Hall',
    };
    s.wizard.values['Public registration path'] = '/city-test';
    s.save();
    expect(s.error).toBe('');
    const row = s.rows.Events.find((row: any) => row.values[0] === 'City test');
    expect(s.eventCityDetails(row).map((city: any) => city.pax)).toEqual([40, 70]);
    s.rows.DRF = [
      {
        id: 'm',
        values: ['Mumbai DRF', '', '', '', 'Active'],
        details: { Event: 'City test', City: 'Mumbai' },
      },
      {
        id: 'p',
        values: ['Pune DRF', '', '', '', 'Active'],
        details: { Event: 'City test', City: 'Pune' },
      },
    ];
    s.recordLink(row, 'DRF', 'Pune');
    expect(s.relatedPanel!.rows).toEqual([['Pune DRF', 'Active']]);
    s.openTask('Events', row);
    s.wizard.values['City details'][0].end = '2026-11-01';
    s.save();
    expect(s.error).toContain('Mumbai');
  });
  it('projects event contacts and only the matching city DRF Sheet IDs into expanded rows', () => {
    const event = s.rows.Events[0];
    event.details['Contact details'] = [{ name: 'Alex' }, { name: 'Sam' }];
    event.details['City details'] = [
      { country: 'India', state: 'Maharashtra', city: 'Mumbai' },
      { country: 'India', state: 'Maharashtra', city: 'Pune' },
      { country: 'India', state: 'Delhi', city: 'Delhi' },
    ];
    s.rows.DRF = [
      {
        values: ['row-1'],
        details: {
          Event: event.values[0],
          Client: event.details.Client,
          City: 'Mumbai',
          Sheet: 'MUM-01',
        },
      },
      { values: ['row-2'], details: { Event: event.values[0], City: 'Mumbai', Sheet: 'MUM-02' } },
      { values: ['row-3'], details: { Event: event.values[0], City: 'Pune', Sheet: 'PUN-01' } },
      {
        values: ['wrong-event'],
        details: { Event: 'Another event', City: 'Mumbai', Sheet: 'WRONG' },
      },
      {
        values: ['wrong-client'],
        details: {
          Event: event.values[0],
          Client: 'Another client',
          City: 'Mumbai',
          Sheet: 'WRONG',
        },
      },
    ];
    s.nav('Events');
    const cities = s.listRows.find((row: any) => row.id === event.id).cityDetails;
    expect(cities.map((city: any) => city.clientContact)).toEqual([
      'Alex, Sam',
      'Alex, Sam',
      'Alex, Sam',
    ]);
    expect(cities.map((city: any) => city.sheetId)).toEqual(['MUM-01, MUM-02', 'PUN-01', '']);
    expect(event.details['City details'][0].sheetId).toBeUndefined();
    delete event.details['Contact details'];
    event.details['Key Client Contacts'] = ['Legacy contact'];
    expect(s.eventCityListDetails(event)[0].clientContact).toBe('Legacy contact');
    event.details['Key Client Contacts'] = [];
    expect(s.eventCityListDetails(event)[0].clientContact).toBe('');
  });
  it('keeps logo optional, removes client banner from the form and changes postal label by country', () => {
    s.openTask('Clients', s.rows.Clients[0]);
    const fields = s.fields(s.wizard.flow);
    expect(fields.some((field: any) => field.label === 'Client banner')).toBe(false);
    expect(fields.find((field: any) => field.label === 'Client logo').required).toBe(false);
    s.wizard.values.Country = 'India';
    expect(s.fieldLabel({ label: 'PIN Code' })).toBe('PIN Code');
    s.wizard.values.Country = 'United Arab Emirates';
    expect(s.fieldLabel({ label: 'PIN Code' })).toBe('Postal code');
  });
  it('rejects invalid event websites and unsupported or oversized images', async () => {
    s.openTask('Events');
    fill();
    s.wizard.values['Event Name'] = 'Website test';
    s.wizard.values['Event website'] = 'javascript:alert(1)';
    s.save();
    expect(s.error).toContain('http or https');
    const before = s.wizard.values['Event logo'];
    await s.file(
      { label: 'Event logo', kind: 'image' },
      { target: { files: [new File(['svg'], 'test.svg', { type: 'image/svg+xml' })] } },
    );
    expect(s.error).toContain('PNG');
    expect(s.wizard.values['Event logo']).toBe(before);
    await s.file(
      { label: 'Event logo', kind: 'image' },
      { target: { files: [{ name: 'large.png', type: 'image/png', size: 3 * 1024 * 1024 }] } },
    );
    expect(s.error).toContain('2 MB');
  });
  it('includes client-only access in Disable User and transfers it to a qualified successor', () => {
    create('pollock@example.com', ['DB Manager']);
    create('successor@example.com', ['DB Manager']);
    const source = s.userRow('pollock@example.com');
    source.details.Client = 'Test Dec 5';
    source.details['Access assignment'] = { Client: 'Test Dec 5', Event: [], City: [] };
    s.beginDisable(source);
    expect(s.disableAssignments).toHaveLength(1);
    expect(s.disableAssignments[0]).toMatchObject({
      kind: 'Client',
      title: 'Test Dec 5',
      field: 'Client',
    });
    const successor = s.userRow('successor@example.com');
    const assignment = s.disableAssignments[0];
    s.openWorkTransfer();
    expect(s.transferSelectedWork({ [assignment.id]: successor.id })).toBe(true);
    expect(s.userRow('pollock@example.com').values[4]).toBe('Active');
    s.beginDisable(s.userRow('pollock@example.com'));
    s.confirmDisable();
    expect(s.error).toBe('');
    expect(s.userRow('pollock@example.com').values[4]).toBe('Disabled');
    expect(s.userRow('pollock@example.com').details['Access assignment'].Client).toBe('');
    expect(s.userRow('successor@example.com').details['Access assignment'].Client).toBe(
      'Test Dec 5',
    );
    expect(s.userRow('successor@example.com').details.Client).toBe('Test Dec 5');
  });
  it('repeats the transfer process for partial work and preserves client/city context', () => {
    create('held@example.com', ['DB Manager']);
    create('replacement@example.com', ['DB Manager']);
    const source = s.userRow('held@example.com');
    const successor = s.userRow('replacement@example.com');
    source.details['Access assignment'] = { Client: 'Test Dec 5', Event: ['Review event'], City: ['Mumbai'] };
    const historyCount = source.history.length;
    s.beginDisable(source);
    const client = s.disableAssignments.find(item => item.kind === 'Client')!;
    s.openWorkTransfer();
    expect(s.transferSelectedWork({ [client.id]: successor.id })).toBe(true);
    expect(s.workTransferProgress?.remaining).toBe(1);
    expect(s.userRow('held@example.com').values[4]).toBe('Active');
    s.beginDisable(s.userRow('held@example.com'));
    expect(s.disableAssignments).toHaveLength(1);
    s.confirmDisable();
    expect(s.error).toContain('Transfer all active work');
    const event = s.disableAssignments[0];
    expect(event.cities).toEqual(['Mumbai']);
    s.openWorkTransfer();
    expect(s.transferSelectedWork({ [event.id]: successor.id })).toBe(true);
    expect(s.workTransferProgress).toMatchObject({ transferred: 2, remaining: 0 });
    expect(s.userRow('held@example.com').values[4]).toBe('Active');
    s.beginDisable(s.userRow('held@example.com'));
    s.confirmDisable();
    expect(s.error).toBe('');
    expect(s.userRow('held@example.com').values[4]).toBe('Disabled');
    expect(s.userRow('held@example.com').history).toHaveLength(historyCount + 3);
    expect(s.pendingAssignments).toHaveLength(0);
    expect(s.userRow('replacement@example.com').details['Access assignment']).toMatchObject({
      Client: 'Test Dec 5', Event: ['Review event'], City: ['Mumbai'],
    });
  });
  it('detects legacy top-level access and excludes successors assigned to another client', () => {
    create('legacy@example.com', ['DB Manager']);
    create('other@example.com', ['DB Manager']);
    const source = s.userRow('legacy@example.com');
    delete source.details['Access assignment'];
    source.details.Client = 'Legacy client';
    source.details.Event = ['Legacy event'];
    source.details.City = ['Pune'];
    const other = s.userRow('other@example.com');
    other.details['Access assignment'] = { Client: 'Other client' };
    s.beginDisable(source);
    expect(s.disableAssignments).toHaveLength(2);
    expect(s.successorsFor(s.disableAssignments[0]).some((row: any) => row.id === other.id)).toBe(
      false,
    );
    s.disableTarget = null;
    create('unlinked@example.com', ['DB Manager']);
    s.beginDisable(s.userRow('unlinked@example.com'));
    expect(s.disableAssignments).toEqual([]);
  });
  it('refuses an unrelated successor before changing held work or account status', () => {
    create();
    s.regs[0].telecaller = 'New User';
    s.beginDisable(s.userRow('new@example.com'));
    const assignment = s.disableAssignments.find((item) => item.kind === 'Calling')!;
    s.openWorkTransfer();
    s.transferSelectedWork({ [assignment.id]: s.userRow(auth.session.email).id });
    expect(s.error).toContain('qualified');
    expect(s.userRow('new@example.com').values[4]).toBe('Active');
    expect(s.regs[0].telecaller).toBe('New User');
  });
  it('uses event branding with the client logo fallback but never the retired client banner', () => {
    const client = s.rows.Clients.find((row: any) => row.values[0] === s.publicClient);
    client.details['Client logo preview'] = 'client-logo';
    client.details['Client banner preview'] = 'retired-banner';
    const event = s.rows.Events.find((row: any) => row.values[0] === s.publicEvent);
    event.details['Event logo preview'] = 'event-logo';
    event.details['Event banner preview'] = 'event-banner';
    expect(s.publicLogo).toBe('event-logo');
    expect(s.publicBanner).toBe('event-banner');
    delete event.details['Event logo preview'];
    delete event.details['Event banner preview'];
    expect(s.publicLogo).toBe('client-logo');
    expect(s.publicBanner).not.toBe('retired-banner');
  });
});
