import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { RolesAndPermissionsPage } from './roles-and-permissions';
import { WorkspaceService } from '../../../../shared/workspace/data-access/workspace.service';
import { AuthService } from '../../../../core/services/login/platform-admin-session';
import { SessionTokens } from '../../../../core/services/login/session-tokens.service';
import { API_BASE_URL_TOKEN } from '../../../../core/config/api.config';
import { WORKSPACE_UI_ACTIONS } from '../../../../shared/workspace/models/workspace-ui-actions';
import { ROLE_API_GATEWAY } from '../../../../shared/workspace/models/role-api-gateway';
import { ApiRoleGateway } from '../../data-access/role-api.gateway';

const roles = [
  {
    id: '00000000-0000-0000-0002-000000000005',
    code: 'ACCOUNT_MANAGER',
    name: 'Account Manager',
    description: null,
    permissions: ['clients.view'],
    status: 'ACTIVE',
    type: 'INTERNAL',
    moduleScopes: { clients: 'ASSIGNED' },
    canAdd: [],
  },
];
const permissions = [{ code: 'clients.view', module: { code: 'clients', name: 'Clients' } }];

describe('API roles table', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [RolesAndPermissionsPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        WorkspaceService,
        ApiRoleGateway,
        { provide: ROLE_API_GATEWAY, useExisting: ApiRoleGateway },
        { provide: API_BASE_URL_TOKEN, useValue: 'https://api.example.com' },
        { provide: SessionTokens, useValue: { requireAccessToken: () => 'test-token' } },
        { provide: WORKSPACE_UI_ACTIONS, useValue: {} },
        {
          provide: AuthService,
          useValue: {
            session: { email: 'admin@example.com', name: 'Admin', role: 'Super User' },
            users: [],
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(WorkspaceService).nav('RoleBuilder');
  });
  afterEach(() => http.verify());

  it('renders a successful paginated response without another click or manual change detection', async () => {
    const fixture = TestBed.createComponent(RolesAndPermissionsPage);
    fixture.detectChanges();
    http
      .expectOne('https://api.example.com/api/v1/roles?page=0&size=10')
      .flush({ items: roles, totalPages: 1 });
    http.expectOne('https://api.example.com/api/v1/permissions').flush(permissions);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('tbody')?.textContent).toContain('Account Manager');
  });
  it('shows the loader until both GET requests complete and prevents duplicate reads', async () => {
    const fixture = TestBed.createComponent(RolesAndPermissionsPage);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="status"]')?.textContent).toContain(
      'Loading roles and permissions',
    );
    expect(fixture.nativeElement.querySelector('app-record-card')).toBeNull();
    expect(fixture.nativeElement.querySelector('[aria-busy="true"]')).not.toBeNull();
    void TestBed.inject(WorkspaceService).loadApiRoles();
    http
      .expectOne('https://api.example.com/api/v1/roles?page=0&size=10')
      .flush({ items: roles, totalPages: 1 });
    const catalog = http.expectOne('https://api.example.com/api/v1/permissions');
    await Promise.resolve();
    expect(fixture.nativeElement.querySelector('[role="status"]')).not.toBeNull();
    catalog.flush(permissions);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[role="status"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[aria-busy="false"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('tbody')?.textContent).toContain('Account Manager');
  });

  it('shows a retry state when permissions fail despite a successful roles response', async () => {
    const fixture = TestBed.createComponent(RolesAndPermissionsPage);
    fixture.detectChanges();
    http
      .expectOne('https://api.example.com/api/v1/roles?page=0&size=10')
      .flush({ items: roles, totalPages: 1 });
    http
      .expectOne('https://api.example.com/api/v1/permissions')
      .flush({}, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Unable to load roles and permissions');
    expect(fixture.nativeElement.querySelector('app-record-card')).toBeNull();
    fixture.nativeElement.querySelector('button').click();
    http
      .expectOne('https://api.example.com/api/v1/roles?page=0&size=10')
      .flush({ items: roles, totalPages: 1 });
    http.expectOne('https://api.example.com/api/v1/permissions').flush(permissions);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('tbody')?.textContent).toContain('Account Manager');
  });

  it('displays a completed empty response as an empty table rather than a loader', async () => {
    const fixture = TestBed.createComponent(RolesAndPermissionsPage);
    fixture.detectChanges();
    http
      .expectOne('https://api.example.com/api/v1/roles?page=0&size=10')
      .flush({ items: [], totalPages: 0 });
    http.expectOne('https://api.example.com/api/v1/permissions').flush(permissions);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[role="status"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-record-card')).not.toBeNull();
    expect(TestBed.inject(WorkspaceService).rows.RoleBuilder).toEqual([]);
  });
  it('uses only API features in the existing create-role permission controls', async () => {
    const fixture = TestBed.createComponent(RolesAndPermissionsPage);
    fixture.detectChanges();
    http
      .expectOne('https://api.example.com/api/v1/roles?page=0&size=10')
      .flush({ items: roles, totalPages: 1 });
    http.expectOne('https://api.example.com/api/v1/permissions').flush([
      {
        code: 'new_feature.view',
        featureName: 'API feature',
        helpText: 'API view help',
        module: { code: 'new', name: 'API module' },
      },
    ]);
    await fixture.whenStable();
    const workspace = TestBed.inject(WorkspaceService);
    workspace.openTask('RoleBuilder');
    http
      .expectOne('https://api.example.com/api/v1/roles?page=0&size=100')
      .flush({ items: roles, totalPages: 1 });
    http
      .expectOne('https://api.example.com/api/v1/permissions')
      .flush([
        {
          code: 'new_feature.view',
          featureName: 'API feature',
          helpText: 'API view help',
          module: { code: 'new', name: 'API module' },
        },
      ]);
    await fixture.whenStable();
    expect(workspace.roleFeatures.map((feature) => feature.name)).toEqual(['API feature']);
    expect(workspace.roleFeatureGroups.map((group) => group.module)).toEqual(['API module']);
    expect(workspace.wizard.values['Feature permissions']).toEqual({ 'new-feature': 'N' });
    workspace.wizard.step = workspace.wizard.flow.steps.findIndex(
      (step: { label: string }) => step.label === 'Permissions',
    );
    workspace.roleModuleExpanded['API module'] = true;
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.role-feature-row')?.textContent).toContain(
      'API feature',
    );
    expect(fixture.nativeElement.querySelectorAll('.role-feature-row')).toHaveLength(1);
    workspace.setRoleFeature('new-feature', 'V');
    expect(workspace.wizard.values['Feature permissions']['new-feature']).toBe('V');
  });
  it('shows a dismissible creation snackbar above the returned list', async () => {
    const fixture = TestBed.createComponent(RolesAndPermissionsPage);
    fixture.detectChanges();
    http
      .expectOne('https://api.example.com/api/v1/roles?page=0&size=10')
      .flush({ items: roles, totalPages: 1 });
    http.expectOne('https://api.example.com/api/v1/permissions').flush(permissions);
    await fixture.whenStable();
    TestBed.inject(WorkspaceService).roleSaveSuccess.set('Role successfully created.');
    await fixture.whenStable();
    const snackbar = fixture.nativeElement.querySelector('.role-success-snackbar') as HTMLElement;
    expect(snackbar.textContent).toContain('Role successfully created.');
    expect(fixture.nativeElement.querySelector('app-record-card')).not.toBeNull();
    snackbar.querySelector<HTMLButtonElement>('button')!.click();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.role-success-snackbar')).toBeNull();
  });

  it('fetches the selected role by ID and keeps the loader visible until fresh details arrive', async () => {
    const fixture = TestBed.createComponent(RolesAndPermissionsPage);
    fixture.detectChanges();
    http
      .expectOne('https://api.example.com/api/v1/roles?page=0&size=10')
      .flush({ items: roles, totalPages: 1 });
    http.expectOne('https://api.example.com/api/v1/permissions').flush(permissions);
    await fixture.whenStable();
    const workspace = TestBed.inject(WorkspaceService);
    const projected = workspace.listRows[0];
    workspace.viewRecord(projected);
    workspace.viewRecord(projected);
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    const detail = http.expectOne('https://api.example.com/api/v1/roles/' + roles[0].id);
    expect(detail.request.method).toBe('GET');
    expect(fixture.nativeElement.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[role="status"]')?.textContent).toContain(
      'Loading roles and permissions',
    );
    expect(fixture.nativeElement.querySelector('app-workspace-record-detail')).toBeNull();
    detail.flush({
      ...roles[0],
      name: 'Fresh API role',
      description: 'Latest description from server',
    });
    await fixture.whenStable();
    expect(workspace.view).toBe('detail');
    expect(workspace.selected.details['Role Name']).toBe('Fresh API role');
    expect(
      fixture.nativeElement.querySelector('app-workspace-record-detail')?.textContent,
    ).toContain('Latest description from server');
    expect(fixture.nativeElement.querySelector('[aria-busy="false"]')).not.toBeNull();
  });

  it('shows an error instead of opening stale details if the role GET fails', async () => {
    const fixture = TestBed.createComponent(RolesAndPermissionsPage);
    fixture.detectChanges();
    http
      .expectOne('https://api.example.com/api/v1/roles?page=0&size=10')
      .flush({ items: roles, totalPages: 1 });
    http.expectOne('https://api.example.com/api/v1/permissions').flush(permissions);
    await fixture.whenStable();
    const workspace = TestBed.inject(WorkspaceService);
    workspace.viewRecord(workspace.listRows[0]);
    http
      .expectOne('https://api.example.com/api/v1/roles/' + roles[0].id)
      .flush({}, { status: 403, statusText: 'Forbidden' });
    await fixture.whenStable();
    expect(workspace.view).toBe('list');
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain(
      'permission',
    );
    expect(fixture.nativeElement.querySelector('app-workspace-record-detail')).toBeNull();
  });
  it('sends page and size from the table controls and displays the server total', async () => {
    const fixture = TestBed.createComponent(RolesAndPermissionsPage);
    fixture.detectChanges();
    http
      .expectOne('https://api.example.com/api/v1/roles?page=0&size=10')
      .flush({ items: roles, totalElements: 25, totalPages: 3 });
    http.expectOne('https://api.example.com/api/v1/permissions').flush(permissions);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.record-count').textContent).toContain('25');
    fixture.nativeElement.querySelector('[aria-label="Next page"]').click();
    http
      .expectOne('https://api.example.com/api/v1/roles?page=1&size=10')
      .flush({
        items: [{ ...roles[0], id: 'second', name: 'Second page role' }],
        totalElements: 25,
        totalPages: 3,
      });
    http.expectOne('https://api.example.com/api/v1/permissions').flush(permissions);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('tbody').textContent).toContain('Second page role');
    const sizes = fixture.nativeElement.querySelector('.pagination select') as HTMLSelectElement;
    sizes.selectedIndex = 2;
    sizes.dispatchEvent(new Event('change', { bubbles: true }));
    http
      .expectOne('https://api.example.com/api/v1/roles?page=0&size=20')
      .flush({ items: roles, totalElements: 25, totalPages: 2 });
    http.expectOne('https://api.example.com/api/v1/permissions').flush(permissions);
    await fixture.whenStable();
    expect(TestBed.inject(WorkspaceService).rolePagination.page).toBe(0);
    expect(TestBed.inject(WorkspaceService).rolePagination.size).toBe(20);
  });
});
