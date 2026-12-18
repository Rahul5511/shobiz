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
  function load() {
    http.expectOne(base + '/users?page=0&size=10').flush({ items: [account], totalPages: 1 });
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
    http.expectOne(base + '/roles?page=0&size=100').flush({ items: [role], totalPages: 1 });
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
    http.expectOne(base + '/roles?page=0&size=100').flush({ items: [role], totalPages: 1 });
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
    http.expectOne(base + '/roles?page=0&size=100').flush({ items: [role], totalPages: 1 });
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
    http.expectOne(base + '/roles?page=0&size=100').flush({ items: [role], totalPages: 1 });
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
    expect(request.request.body.clientId).toBeUndefined();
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
    http.expectOne(base + '/roles?page=0&size=100').flush({ items: [role], totalPages: 1 });
    await fixture.whenStable();
    fixture.nativeElement.querySelector('[aria-label="Next page"]').click();
    http
      .expectOne(base + '/users?page=1&size=10')
      .flush({
        items: [{ ...account, id: 'second', name: 'Second page user' }],
        totalElements: 30,
        totalPages: 3,
      });
    http.expectOne(base + '/roles?page=0&size=100').flush({ items: [role], totalPages: 1 });
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('tbody').textContent).toContain('Second page user');
    const sizes = fixture.nativeElement.querySelector('.pagination select') as HTMLSelectElement;
    sizes.selectedIndex = 2;
    sizes.dispatchEvent(new Event('change', { bubbles: true }));
    http
      .expectOne(base + '/users?page=0&size=20')
      .flush({ items: [account], totalElements: 30, totalPages: 2 });
    http.expectOne(base + '/roles?page=0&size=100').flush({ items: [role], totalPages: 1 });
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
    http.expectOne(base + '/roles?page=0&size=100').flush({ items: [role], totalPages: 1 });
    await vi.waitFor(() => {
      const request = http.expectOne(base + '/users?page=0&size=20');
      request.flush({
        items: [{ ...account, name: 'Latest user' }],
        totalElements: 30,
        totalPages: 2,
      });
    });
    http.expectOne(base + '/roles?page=0&size=100').flush({ items: [role], totalPages: 1 });
    await fixture.whenStable();
    expect(workspace.rows.Admin[0].values[0]).toBe('Latest user');
    expect(workspace.userPagination.size).toBe(20);
  });
});
