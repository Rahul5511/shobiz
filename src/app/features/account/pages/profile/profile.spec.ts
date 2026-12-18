import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ProfilePage } from './profile';
import { API_BASE_URL_TOKEN } from '../../../../core/config/api.config';
import { SessionTokens } from '../../../../core/services/login/session-tokens.service';
import { AuthService } from '../../../../core/services/login/platform-admin-session';
import { WorkspaceService } from '../../../../shared/workspace/data-access/workspace.service';

describe('Profile API permissions', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ProfilePage],
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: API_BASE_URL_TOKEN, useValue: 'https://identity.example.com' },
        { provide: SessionTokens, useValue: { accessToken: () => 'access' } },
        { provide: AuthService, useValue: { session: { roles: ['STATIC_ROLE'] } } },
        { provide: WorkspaceService, useValue: { view: 'account' } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  function open() {
    const fixture = TestBed.createComponent(ProfilePage);
    fixture.componentRef.setInput('context', { profileTab: 'permissions' });
    fixture.detectChanges();
    return fixture;
  }
  it('shows only roles and permission actions returned by me without a Module column', async () => {
    const fixture = open();
    expect(fixture.nativeElement.textContent).toContain('Loading your roles');
    const request = http.expectOne('https://identity.example.com/api/v1/me');
    expect(request.request.headers.get('Authorization')).toBe('Bearer access');
    request.flush({ roles: ['API_ROLE'], permissions: ['users.view', 'users.manage', 'new_feature.export'] });
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('API_ROLE');
    expect(root.textContent).not.toContain('STATIC_ROLE');
    expect([...root.querySelectorAll('th')].map(th => th.textContent)).toEqual(['Workspace', 'Available actions']);
    expect(root.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(root.textContent).toContain('view · manage');
    expect(root.textContent).toContain('new_feature');
    fixture.destroy();
  });
  it('shows an empty permission state instead of demo access', async () => {
    const fixture = open();
    http.expectOne('https://identity.example.com/api/v1/me').flush({ roles: [], permissions: [] });
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('No roles assigned');
    expect(fixture.nativeElement.textContent).toContain('No permissions assigned');
    expect(fixture.nativeElement.querySelector('table')).toBeNull();
    fixture.destroy();
  });
  it('provides a retry after failure without displaying static permissions', async () => {
    const fixture = open();
    http.expectOne('https://identity.example.com/api/v1/me').flush({}, { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    const alert = fixture.nativeElement.querySelector('[role="alert"]');
    expect(alert.textContent).toContain('Unable to load');
    alert.querySelector('button').click();
    http.expectOne('https://identity.example.com/api/v1/me').flush({ roles: ['REVIEWER'], permissions: ['reports.view'] });
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('REVIEWER');
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
    fixture.destroy();
  });
});
