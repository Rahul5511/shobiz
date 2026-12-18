import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { API_BASE_URL_TOKEN } from '../../../../core/config/api.config';
import { SessionTokens } from '../../../../core/services/login/session-tokens.service';
import { AuthService } from '../../../../core/services/login/platform-admin-session';
import { UsersPage } from './users';
import { ApiUserGateway } from '../../data-access/user-api.gateway';
import { USER_API_GATEWAY } from '../../../../shared/workspace/models/user-api-gateway';
import { WORKSPACE_UI_ACTIONS } from '../../../../shared/workspace/models/workspace-ui-actions';
import { WorkspaceService } from '../../../../shared/workspace/data-access/workspace.service';
const role = { id: 'api-role-id', code: 'CUSTOM', name: 'API Role', status: 'ACTIVE' };
const account = {
  id: 'api-user-id',
  email: 'api@example.com',
  name: 'API User',
  status: 'ACTIVE',
  roles: [role],
};

describe('Users API UI', () => {
  let http: HttpTestingController;
  let workspace: WorkspaceService;
  const base = 'https://api.example.com/api/v1';
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [UsersPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        WorkspaceService,
        ApiUserGateway,
        { provide: USER_API_GATEWAY, useExisting: ApiUserGateway },
        { provide: API_BASE_URL_TOKEN, useValue: 'https://api.example.com' },
        { provide: SessionTokens, useValue: { requireAccessToken: () => 'token' } },
        {
          provide: AuthService,
          useValue: {
            session: { email: 'admin@example.com', name: 'Admin', role: 'Super User' },
            users: [],
          },
        },
        { provide: WORKSPACE_UI_ACTIONS, useValue: {} },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    workspace = TestBed.inject(WorkspaceService);
    workspace.nav('Admin');
  });
  afterEach(() => http.verify());
  it('defers role requests until create and shows a dropdown loader with retry on failure', async () => {
    const fixture = TestBed.createComponent(UsersPage);
    fixture.detectChanges();
    http.expectOne(base + '/users?page=0&size=10').flush({ items: [account], totalPages: 1 });
    await fixture.whenStable();
    http.expectNone(base + '/roles?page=0&size=100');
    http.expectNone(base + '/permissions');
    workspace.openTask('Admin');
    workspace.wizard.step = workspace.wizard.flow.steps.findIndex((step: any) => step.label === 'Roles & Assignment');
    fixture.detectChanges();
    const trigger = fixture.nativeElement.querySelector('button[id="Roles"]') as HTMLButtonElement;
    expect(trigger.textContent).toContain('Loading roles');
    trigger.click();
    fixture.detectChanges();
    const popover = fixture.nativeElement.querySelector('.assignment-popover') as HTMLElement;
    expect(popover.querySelector('[role="status"]')?.textContent).toContain('Loading roles and permissions');
    await Promise.resolve();
    await Promise.resolve();
    fixture.detectChanges();
    expect((popover.querySelector('input[type="search"]') as HTMLInputElement).disabled).toBe(true);
    http.expectOne(base + '/roles?page=0&size=100').flush({}, { status: 503, statusText: 'Unavailable' });
    await fixture.whenStable();
    expect(popover.querySelector('[role="alert"]')).not.toBeNull();
    const retry = Array.from(popover.querySelectorAll('button')).find(button => button.textContent?.trim() === 'Try again')!;
    retry.click();
    http.expectOne(base + '/roles?page=0&size=100').flush({ items: [role], totalPages: 1 });
    await fixture.whenStable();
    expect(popover.textContent).toContain('API Role');
    expect(workspace.userRoleLoading()).toBe(false);
    await workspace.ensureUserRoleData();
    http.expectNone(base + '/roles?page=0&size=100');
    fixture.destroy();
  });
  it('removes cached API users and assignments while retaining local drafts and pending work', () => {
    const rows = structuredClone(workspace.rows);
    rows.Admin = [{ id: 'stale-user', values: ['Cached user'], details: { Client: 'Cached assignment' } }];
    localStorage.setItem('ngage-demo-data', JSON.stringify({
      rows,
      drafts: { unfinished: { value: 'keep draft' } },
      pendingAssignments: [{ id: 'pending-work', title: 'Keep pending work' }],
    }));
    const restored = TestBed.runInInjectionContext(() => new WorkspaceService());
    expect(restored.rows.Admin.some((row: any) => row.id === 'stale-user')).toBe(false);
    const stored = JSON.parse(localStorage.getItem('ngage-demo-data')!);
    expect(stored.rows.Admin).toBeUndefined();
    expect(stored.drafts.unfinished.value).toBe('keep draft');
    expect(stored.pendingAssignments[0].id).toBe('pending-work');
    expect(stored.rows.Events).toBeDefined();
    restored.persist();
    expect(JSON.parse(localStorage.getItem('ngage-demo-data')!).rows.Admin).toBeUndefined();
  });
  it('loads fresh API assignments for disabling and retains dummy calling records', async () => {
    const fixture = TestBed.createComponent(UsersPage);
    fixture.detectChanges();
    load();
    await fixture.whenStable();
    const user = workspace.rows.Admin[0];
    const client = workspace.rows.Clients[0];
    client.details['Account Manager'] = user.values[0];
    const event = workspace.rows.Events[0];
    event.eventId = 101;
    const city = workspace.rows.Cities[0];
    city.cityId = 17;
    const calling = workspace.regs[0];
    calling.telecaller = user.values[1];
    workspace.beginDisable(user);
    expect(workspace.disableTarget).toBeNull();
    http.expectOne(base + '/users/api-user-id').flush({
      ...account, clientId: 'unloaded-client', eventIds: [101, 999999], cityIds: [17, 888888],
    });
    await fixture.whenStable();
    const assignments = workspace.disableAssignments;
    expect(assignments.filter(item => item.kind === 'Client').map(item => item.title)).toEqual(['unloaded-client']);
    expect(assignments.filter(item => item.kind === 'Event').map(item => item.title)).toEqual([event.values[0], '999999']);
    expect(assignments.filter(item => item.kind === 'City').map(item => item.title)).toEqual([city.values[0], '888888']);
    expect(assignments.some(item => item.kind === 'Calling' && item.recordId === calling.id)).toBe(true);
    expect(fixture.nativeElement.querySelector('dialog').textContent).toContain('unloaded-client');
    fixture.destroy();
  });
  it('selects and removes roles through the assignment dropdown without saving', async () => {
    const fixture = TestBed.createComponent(UsersPage);
    fixture.detectChanges();
    load();
    await fixture.whenStable();
    workspace.openTask('Admin');
    workspace.wizard.step = workspace.wizard.flow.steps.findIndex((step: any) => step.label === 'Roles & Assignment');
    fixture.detectChanges();
    const trigger = fixture.nativeElement.querySelector('button[id="Roles"]') as HTMLButtonElement;
    expect(trigger.textContent).toContain('Please select');
    trigger.click();
    fixture.detectChanges();
    const option = fixture.nativeElement.querySelector('.assignment-options input') as HTMLInputElement;
    option.click();
    fixture.detectChanges();
    expect(workspace.wizard.values.Roles).toEqual(['API Role']);
    expect(trigger.textContent).toContain('1 selected');
    const remove = fixture.nativeElement.querySelector('button[aria-label="Remove API Role"]') as HTMLButtonElement;
    expect(remove).not.toBeNull();
    remove.click();
    fixture.detectChanges();
    expect(workspace.wizard.values.Roles).toEqual([]);
    expect(trigger.textContent).toContain('Please select');
  });
  function load() {
    http.expectOne(base + '/users?page=0&size=10').flush({ items: [account], totalPages: 1 });
    http.expectNone(base + '/roles?page=0&size=100');
    void workspace.ensureUserRoleData();
    http.expectOne(base + '/roles?page=0&size=100').flush({ items: [role], totalPages: 1 });
  }
  async function reloadPage(
    user: Omit<typeof account, 'roles'> & {
      clientId?: string;
      roles: { id: string; code: string; name: string; status?: string }[];
    } = account,
  ) {
    await vi.waitFor(() => {
      const requests = http.match(base + '/users?page=0&size=10');
      expect(requests).toHaveLength(1);
      requests[0].flush({ items: [user], totalElements: 1, totalPages: 1 });
    });
    http.expectNone(base + '/roles?page=0&size=100');
  }
  it('shows the initial loader, replaces demo users, and fetches fresh View details', async () => {
    const fixture = TestBed.createComponent(UsersPage);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="status"]')?.textContent).toContain(
      'Loading users',
    );
    load();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('tbody')?.textContent).toContain('API User');
    expect(workspace.rows.Admin).toHaveLength(1);
    workspace.viewRecord(workspace.listRows[0]);
    workspace.viewRecord(workspace.listRows[0]);
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[aria-busy="true"]')).not.toBeNull();
    http.expectOne(base + '/users/api-user-id').flush({ ...account, name: 'Fresh API name' });
    await fixture.whenStable();
    expect(workspace.view).toBe('detail');
    expect(fixture.nativeElement.querySelector('h1')?.textContent).toContain('Fresh API name');
  });
  it('loads fresh edit values and keeps them on a failed save, then returns to the list after success', async () => {
    const fixture = TestBed.createComponent(UsersPage);
    fixture.detectChanges();
    load();
    await fixture.whenStable();
    workspace.editRecord(workspace.listRows[0]);
    http.expectOne(base + '/users/api-user-id').flush({ ...account, name: 'Editable API name' });
    await fixture.whenStable();
    expect(workspace.wizard.values.Name).toBe('Editable API name');
    workspace.wizard.values.Name = 'Updated API name';
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    workspace.save();
    workspace.save();
    expect(workspace.userSaving()).toBe(true);
    http.expectOne(base + '/users/api-user-id').flush(account);
    await Promise.resolve();
    await Promise.resolve();
    const update = http.expectOne(base + '/users/api-user-id');
    expect(update.request.method).toBe('PUT');
    update.flush({}, { status: 403, statusText: 'Forbidden' });
    await fixture.whenStable();
    expect(workspace.wizard.values.Name).toBe('Updated API name');
    expect(workspace.userSaving()).toBe(false);
    expect(workspace.error).toContain('permission');
    workspace.save();
    http.expectOne(base + '/users/api-user-id').flush(account);
    await Promise.resolve();
    await Promise.resolve();
    http.expectOne(base + '/users/api-user-id').flush(null);
    await reloadPage({ ...account, name: 'Updated API name' });
    await fixture.whenStable();
    expect(workspace.wizard).toBeNull();
    expect(workspace.view).toBe('list');
    expect(fixture.nativeElement.querySelector('.user-success-snackbar')?.textContent).toContain(
      'successfully updated',
    );
  });
  it('creates a user using role IDs, keeps the fields, and announces the activation invitation', async () => {
    const fixture = TestBed.createComponent(UsersPage);
    fixture.detectChanges();
    load();
    await fixture.whenStable();
    workspace.openTask('Admin');
    await fixture.whenStable();
    workspace.wizard.values.Name = 'New User';
    workspace.wizard.values.Email = 'new@example.com';
    workspace.wizard.values.Roles = ['API Role'];
    workspace.save();
    workspace.save();
    const request = http.expectOne(base + '/users');
    expect(request.request.method).toBe('POST');
    expect(request.request.body.roleIds).toEqual(['api-role-id']);
    expect(workspace.userSaving()).toBe(true);
    request.flush({ userId: 'new-user', status: 'PENDING', roles: [role] });
    await reloadPage({ ...account, id: 'new-user', status: 'PENDING' });
    await fixture.whenStable();
    expect(workspace.wizard).toBeNull();
    expect(workspace.rows.Admin[0].values[4]).toBe('Pending');
    expect(fixture.nativeElement.querySelector('.user-success-snackbar')?.textContent).toContain(
      'Activation invitation requested',
    );
  });
  it('shows a retry state for a failed list request', async () => {
    const fixture = TestBed.createComponent(UsersPage);
    fixture.detectChanges();
    http
      .expectOne(base + '/users?page=0&size=10')
      .flush({}, { status: 500, statusText: 'Server Error' });
    http.expectNone(base + '/roles?page=0&size=100');
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain(
      'Unable to load users',
    );
    fixture.nativeElement.querySelector('button').click();
    load();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('tbody')?.textContent).toContain('API User');
  });
  it('confirms suspension through the API before mutating local work or closing the dialog', async () => {
    const fixture = TestBed.createComponent(UsersPage);
    fixture.detectChanges();
    load();
    await fixture.whenStable();
    workspace.beginDisable(workspace.listRows[0]);
    http.expectOne(base + '/users/api-user-id').flush(account);
    await fixture.whenStable();
    workspace.confirmDisable();
    workspace.confirmDisable();
    expect(workspace.userSaving()).toBe(true);
    const request = http.expectOne(base + '/users/api-user-id/status');
    expect(request.request.body).toEqual({ status: 'SUSPENDED' });
    request.flush({}, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(workspace.disableTarget).not.toBeNull();
    expect(workspace.rows.Admin[0].values[4]).toBe('Active');
    expect(workspace.userSaving()).toBe(false);
    workspace.confirmDisable();
    http.expectOne(base + '/users/api-user-id/status').flush(null);
    await Promise.resolve();
    await Promise.resolve();
    http.expectOne(base + '/users/api-user-id').flush({ ...account, status: 'SUSPENDED' });
    await reloadPage({ ...account, status: 'SUSPENDED' });
    await fixture.whenStable();
    expect(workspace.disableTarget).toBeNull();
    expect(workspace.rows.Admin[0].values[4]).toBe('Disabled');
  });
  it('reactivates a disabled user with button feedback and respects the returned pending state', async () => {
    const fixture = TestBed.createComponent(UsersPage);
    fixture.detectChanges();
    http
      .expectOne(base + '/users?page=0&size=10')
      .flush({ items: [{ ...account, status: 'SUSPENDED' }], totalPages: 1 });
    http.expectNone(base + '/roles?page=0&size=100');
    await fixture.whenStable();
    const button = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.trim() === 'Enable')!;
    button.click();
    await Promise.resolve();
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(button.disabled).toBe(true);
    expect(button.textContent).toContain('Enabling...');
    http.expectOne(base + '/users/api-user-id/status').flush(null);
    await Promise.resolve();
    await Promise.resolve();
    http.expectOne(base + '/users/api-user-id').flush({ ...account, status: 'PENDING' });
    await reloadPage({ ...account, status: 'PENDING' });
    await fixture.whenStable();
    expect(workspace.rows.Admin[0].values[4]).toBe('Pending');
    expect(fixture.nativeElement.querySelector('.user-success-snackbar')?.textContent).toContain(
      'Activation invitation requested',
    );
  });

  it('shows an empty API list without restoring demo accounts', async () => {
    const fixture = TestBed.createComponent(UsersPage);
    fixture.detectChanges();
    http.expectOne(base + '/users?page=0&size=10').flush({ items: [], totalPages: 0 });
    http.expectNone(base + '/roles?page=0&size=100');
    await fixture.whenStable();
    expect(workspace.rows.Admin).toEqual([]);
    expect(fixture.nativeElement.querySelector('[aria-busy="false"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('tbody')?.textContent).toContain('No');
  });
  it('keeps existing client mappings when only the name is edited', async () => {
    const fixture = TestBed.createComponent(UsersPage);
    fixture.detectChanges();
    load();
    await fixture.whenStable();
    const client = workspace.rows.Clients[0];
    workspace.editRecord(workspace.listRows[0]);
    http.expectOne(base + '/users/api-user-id').flush({ ...account, clientId: String(client.id) });
    await fixture.whenStable();
    workspace.wizard.values.Name = 'Name only edit';
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    workspace.save();
    http.expectOne(base + '/users/api-user-id').flush({ ...account, clientId: String(client.id) });
    await Promise.resolve();
    await Promise.resolve();
    const request = http.expectOne(base + '/users/api-user-id');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body.clientId).toBe(String(client.id));
    request.flush(null);
    await reloadPage({ ...account, clientId: String(client.id) });
    await fixture.whenStable();
    expect(workspace.rows.Admin[0].details['Mapped client IDs']).toEqual([String(client.id)]);
  });
  it('keeps an existing Platform Admin role visible and locked during editing', async () => {
    const fixture = TestBed.createComponent(UsersPage);
    fixture.detectChanges();
    load();
    await fixture.whenStable();
    const protectedRoles = [
      role,
      { id: 'platform-id', code: 'PLATFORM_ADMIN', name: 'Platform Admin' },
    ];
    workspace.editRecord(workspace.listRows[0]);
    http.expectOne(base + '/users/api-user-id').flush({ ...account, roles: protectedRoles });
    await fixture.whenStable();
    expect(workspace.roleOptions()).toContain('Super User');
    expect(workspace.userRoleLocked('Super User')).toBe(true);
    workspace.save();
    expect(workspace.userSaving()).toBe(true);
    http.expectOne(base + '/users/api-user-id').flush({ ...account, roles: protectedRoles });
    await Promise.resolve();
    await Promise.resolve();
    const request = http.expectOne(base + '/users/api-user-id');
    expect(request.request.body.roleIds).toEqual(['api-role-id', 'platform-id']);
    request.flush(null);
    await reloadPage({ ...account, roles: protectedRoles });
    await fixture.whenStable();
    expect(workspace.wizard).toBeNull();
  });
  it('requests only the selected user page and resets to page zero when size changes', async () => {
    const fixture = TestBed.createComponent(UsersPage);
    fixture.detectChanges();
    http
      .expectOne(base + '/users?page=0&size=10')
      .flush({ items: [account], totalElements: 30, totalPages: 3 });
    http.expectNone(base + '/roles?page=0&size=100');
    await fixture.whenStable();
    fixture.nativeElement.querySelector('[aria-label="Next page"]').click();
    http.expectOne(base + '/users?page=1&size=10').flush({
      items: [{ ...account, id: 'second', name: 'Second page user' }],
      totalElements: 30,
      totalPages: 3,
    });
    http.expectNone(base + '/roles?page=0&size=100');
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('tbody').textContent).toContain('Second page user');
    const sizes = fixture.nativeElement.querySelector('.pagination select') as HTMLSelectElement;
    sizes.selectedIndex = 2;
    sizes.dispatchEvent(new Event('change', { bubbles: true }));
    http
      .expectOne(base + '/users?page=0&size=20')
      .flush({ items: [account], totalElements: 30, totalPages: 2 });
    http.expectNone(base + '/roles?page=0&size=100');
    await fixture.whenStable();
    expect(workspace.userPagination.size).toBe(20);
    expect(workspace.userPagination.page).toBe(0);
  });

  it('ignores an obsolete page response and loads the latest selected page size', async () => {
    const fixture = TestBed.createComponent(UsersPage);
    fixture.detectChanges();
    load();
    await fixture.whenStable();
    workspace.changeListPage({ page: 1, size: 10 });
    workspace.changeListPage({ page: 0, size: 20 });
    http
      .expectOne(base + '/users?page=1&size=10')
      .flush({ items: [{ ...account, name: 'Obsolete user' }], totalElements: 30, totalPages: 3 });
    http.expectNone(base + '/roles?page=0&size=100');
    await vi.waitFor(() => {
      const request = http.expectOne(base + '/users?page=0&size=20');
      request.flush({
        items: [{ ...account, name: 'Latest user' }],
        totalElements: 30,
        totalPages: 2,
      });
    });
    http.expectNone(base + '/roles?page=0&size=100');
    await fixture.whenStable();
    expect(workspace.rows.Admin[0].values[0]).toBe('Latest user');
    expect(workspace.userPagination.size).toBe(20);
  });
  it('sends the selected client and numeric event/city IDs when creating a user', async () => {
    const fixture = TestBed.createComponent(UsersPage);
    fixture.detectChanges();
    load();
    await fixture.whenStable();
    const client = workspace.rows.Clients[0];
    client.clientId = 'backend-client';
    const event = workspace.rows.Events[0];
    event.eventId = 101;
    const city = workspace.rows.Cities[0];
    city.cityId = 1;
    workspace.openTask('Admin');
    await fixture.whenStable();
    Object.assign(workspace.wizard.values, {
      Name: 'Assigned User',
      Email: 'assigned@example.com',
      Roles: ['API Role'],
      Client: client.values[0],
      Event: [event.values[0]],
      City: [city.values[0]],
    });
    workspace.save();
    const request = http.expectOne(base + '/users');
    expect(request.request.body).toEqual({
      name: 'Assigned User',
      email: 'assigned@example.com',
      roleIds: ['api-role-id'],
      clientId: 'backend-client',
      eventIds: [101],
      cityIds: [1],
    });
    request.flush({ userId: 'assigned-id', status: 'PENDING', roles: [role] });
    await reloadPage({ ...account, id: 'assigned-id', status: 'PENDING' });
    await fixture.whenStable();
  });

  it('hydrates assignments on edit and sends explicit empty event/city arrays when cleared', async () => {
    const fixture = TestBed.createComponent(UsersPage);
    fixture.detectChanges();
    load();
    await fixture.whenStable();
    const event = workspace.rows.Events[0];
    event.eventId = 101;
    const city = workspace.rows.Cities[0];
    city.cityId = 1;
    workspace.editRecord(workspace.listRows[0]);
    http
      .expectOne(base + '/users/api-user-id')
      .flush({ ...account, clientId: 'keep-client', eventIds: [101], cityIds: [1] });
    await fixture.whenStable();
    expect(workspace.wizard.values.Event).toEqual([event.values[0]]);
    expect(workspace.wizard.values.City).toEqual([city.values[0]]);
    workspace.wizard.values.Event = [];
    workspace.wizard.values.City = [];
    workspace.save();
    http
      .expectOne(base + '/users/api-user-id')
      .flush({ ...account, clientId: 'keep-client', eventIds: [101], cityIds: [1] });
    await Promise.resolve();
    await Promise.resolve();
    const request = http.expectOne(base + '/users/api-user-id');
    expect(request.request.body.clientId).toBe('keep-client');
    expect(request.request.body.eventIds).toEqual([]);
    expect(request.request.body.cityIds).toEqual([]);
    request.flush(null);
    await reloadPage();
    await fixture.whenStable();
  });

  it('reports missing numeric event IDs instead of silently omitting selected assignments', async () => {
    const fixture = TestBed.createComponent(UsersPage);
    fixture.detectChanges();
    load();
    await fixture.whenStable();
    workspace.openTask('Admin');
    await fixture.whenStable();
    Object.assign(workspace.wizard.values, {
      Name: 'Assigned User',
      Email: 'assigned@example.com',
      Roles: ['API Role'],
      Event: ['Unmapped event'],
    });
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    workspace.save();
    await fixture.whenStable();
    expect(workspace.error).toContain('numeric API ID');
    expect(workspace.wizard).not.toBeNull();
    http.expectNone(base + '/users');
  });
  it('backfills numeric IDs in previously saved static catalogs without resetting records', () => {
    const rows = structuredClone(workspace.rows);
    for (const row of rows.Events) delete row.eventId;
    for (const row of rows.Cities) delete row.cityId;
    rows.Events[0].details.Remarks = 'Keep my existing edits';
    localStorage.setItem('ngage-demo-data', JSON.stringify({ rows }));
    const restored = TestBed.runInInjectionContext(() => new WorkspaceService());
    expect(restored.rows.Events[0].eventId).toBe(101);
    expect(restored.rows.Cities[0].cityId).toBe(1);
    expect(restored.rows.Events[0].id).toBe(rows.Events[0].id);
    expect(restored.rows.Events[0].details.Remarks).toBe('Keep my existing edits');
  });

});
