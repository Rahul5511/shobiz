import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Observable } from 'rxjs';
import contract from '../../postman.json';
import { API_BASE_URL_TOKEN } from './core/config/api.config';
import { AccountService } from './features/account/services/account.service';
import { PhoneVerificationService } from './features/account/services/phone-verification.service';
import { SessionsService } from './features/account/services/sessions.service';
import { AuthenticationService } from './features/login/services/authentication.service';
import { PasswordRecoveryService } from './features/login/services/password-recovery.service';
import { SsoService } from './features/login/services/sso.service';
import { PermissionsService } from './features/manage-access/services/permissions.service';
import { RolesService } from './features/manage-access/services/roles.service';
import { UsersService } from './features/manage-access/services/users.service';

interface ApiCase {
  readonly name: string;
  readonly method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  readonly path: string;
  readonly invoke: () => Observable<unknown>;
  readonly body?: unknown;
  readonly protected?: boolean;
  readonly deviceId?: string;
}

const token = 'test-access-token';
const deviceId = 'browser-device-123';
const refresh = { refreshToken: 'test-refresh-token' };
const role = { name: 'Stage manager', permissions: ['event.read'] };
const cases: readonly ApiCase[] = [
  {
    name: 'refresh tokens',
    method: 'POST',
    path: '/api/v1/auth/refresh',
    body: refresh,
    deviceId,
    invoke: () => TestBed.inject(AuthenticationService).refresh(refresh, deviceId),
  },
  {
    name: 'logout',
    method: 'POST',
    path: '/api/v1/auth/logout',
    body: refresh,
    invoke: () => TestBed.inject(AuthenticationService).logout(refresh),
  },
  {
    name: 'request OTP',
    method: 'POST',
    path: '/api/v1/auth/otp/request',
    body: { phone: '+919876543210' },
    invoke: () => TestBed.inject(AuthenticationService).requestOtp({ phone: '+919876543210' }),
  },
  {
    name: 'verify OTP',
    method: 'POST',
    path: '/api/v1/auth/otp/verify',
    body: { challengeId: 'challenge', code: '123456' },
    deviceId,
    invoke: () =>
      TestBed.inject(AuthenticationService).verifyOtp(
        { challengeId: 'challenge', code: '123456' },
        deviceId,
      ),
  },
  {
    name: 'activate account',
    method: 'POST',
    path: '/api/v1/activation',
    body: { challengeId: 'challenge', code: '123456', password: 'long-password' },
    deviceId,
    invoke: () =>
      TestBed.inject(AuthenticationService).activate(
        { challengeId: 'challenge', code: '123456', password: 'long-password' },
        deviceId,
      ),
  },
  {
    name: 'exchange SSO code',
    method: 'POST',
    path: '/api/v1/auth/sso/exchange',
    body: { code: 'one-time-code' },
    deviceId,
    invoke: () => TestBed.inject(SsoService).exchange({ code: 'one-time-code' }, deviceId),
  },
  {
    name: 'reset password',
    method: 'POST',
    path: '/api/v1/password/reset',
    body: { email: 'user@example.com', code: '123456', newPassword: 'new-password' },
    invoke: () =>
      TestBed.inject(PasswordRecoveryService).resetPassword({
        email: 'user@example.com',
        code: '123456',
        newPassword: 'new-password',
      }),
  },
  {
    name: 'current user',
    method: 'GET',
    path: '/api/v1/me',
    protected: true,
    invoke: () => TestBed.inject(AccountService).getMe(token),
  },
  {
    name: 'change password',
    method: 'PUT',
    path: '/api/v1/password',
    protected: true,
    body: { currentPassword: 'current-password', newPassword: 'new-password' },
    invoke: () =>
      TestBed.inject(AccountService).changePassword(
        { currentPassword: 'current-password', newPassword: 'new-password' },
        token,
      ),
  },
  {
    name: 'list sessions',
    method: 'GET',
    path: '/api/v1/me/sessions',
    protected: true,
    invoke: () => TestBed.inject(SessionsService).list(token),
  },
  {
    name: 'end other sessions',
    method: 'DELETE',
    path: '/api/v1/me/sessions',
    protected: true,
    invoke: () => TestBed.inject(SessionsService).endOthers(token),
  },
  {
    name: 'end session',
    method: 'DELETE',
    path: '/api/v1/me/sessions/{sessionId}',
    protected: true,
    invoke: () => TestBed.inject(SessionsService).end('id/with space', token),
  },
  {
    name: 'start phone verification',
    method: 'POST',
    path: '/api/v1/phone/verification',
    protected: true,
    body: { phone: '+919876543210' },
    invoke: () => TestBed.inject(PhoneVerificationService).start({ phone: '+919876543210' }, token),
  },
  {
    name: 'verify phone',
    method: 'POST',
    path: '/api/v1/phone/verification/{challengeId}/verify',
    protected: true,
    body: { code: '123456' },
    invoke: () =>
      TestBed.inject(PhoneVerificationService).verify('id/with space', { code: '123456' }, token),
  },
  {
    name: 'get user',
    method: 'GET',
    path: '/api/v1/users/{userId}',
    protected: true,
    invoke: () => TestBed.inject(UsersService).get('id/with space', token),
  },
  {
    name: 'create user',
    method: 'POST',
    path: '/api/v1/users',
    protected: true,
    body: { email: 'user@example.com', name: 'User', roleIds: ['role-id'] },
    invoke: () =>
      TestBed.inject(UsersService).create(
        { email: 'user@example.com', name: 'User', roleIds: ['role-id'] },
        token,
      ),
  },
  {
    name: 'update user',
    method: 'PUT',
    path: '/api/v1/users/{userId}',
    protected: true,
    body: { name: 'Updated user', roleIds: ['role-id'] },
    invoke: () =>
      TestBed.inject(UsersService).update(
        'id/with space',
        { name: 'Updated user', roleIds: ['role-id'] },
        token,
      ),
  },
  {
    name: 'change user status',
    method: 'PUT',
    path: '/api/v1/users/{userId}/status',
    protected: true,
    body: { status: 'SUSPENDED' },
    invoke: () =>
      TestBed.inject(UsersService).changeStatus('id/with space', { status: 'SUSPENDED' }, token),
  },
  {
    name: 'list roles',
    method: 'GET',
    path: '/api/v1/roles',
    protected: true,
    invoke: () => TestBed.inject(RolesService).listPage({}, token),
  },
  {
    name: 'get role',
    method: 'GET',
    path: '/api/v1/roles/{roleId}',
    protected: true,
    invoke: () => TestBed.inject(RolesService).get('id/with space', token),
  },
  {
    name: 'create role',
    method: 'POST',
    path: '/api/v1/roles',
    protected: true,
    body: { ...role, code: 'STAGE_MANAGER' },
    invoke: () => TestBed.inject(RolesService).create({ ...role, code: 'STAGE_MANAGER' }, token),
  },
  {
    name: 'update role',
    method: 'PUT',
    path: '/api/v1/roles/{roleId}',
    protected: true,
    body: role,
    invoke: () => TestBed.inject(RolesService).update('id/with space', role, token),
  },
  {
    name: 'delete role',
    method: 'DELETE',
    path: '/api/v1/roles/{roleId}',
    protected: true,
    invoke: () => TestBed.inject(RolesService).delete('id/with space', token),
  },
  {
    name: 'list permissions',
    method: 'GET',
    path: '/api/v1/permissions',
    protected: true,
    invoke: () => TestBed.inject(PermissionsService).list(token),
  },
];

describe('API service contracts (no live backend)', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL_TOKEN, useValue: 'https://api.example.com/' },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  for (const test of cases) {
    it(`matches the OpenAPI method, body and response for ${test.name}`, () => {
      const next = vi.fn();
      const complete = vi.fn();
      const call = test.invoke();
      http.expectNone(() => true);
      call.subscribe({ next, complete });
      const path = test.path.replace(/\{[^}]+\}/g, encodeURIComponent('id/with space'));
      const req = http.expectOne(`https://api.example.com${path}`);
      expect(req.request.method).toBe(test.method);
      expect(req.request.body).toEqual(test.body ?? null);
      expect(req.request.headers.get('Authorization')).toBe(
        test.protected ? `Bearer ${token}` : null,
      );
      expect(req.request.headers.get('X-Device-Id')).toBe(test.deviceId ?? null);
      expect(req.request.timeout).toBe(15_000);
      const paths = contract.paths as Record<
        string,
        Record<
          string,
          { responses: Record<string, { content?: Record<string, { schema: { type?: string } }> }> }
        >
      >;
      const operation = paths[test.path][test.method.toLowerCase()];
      const [status, response] = Object.entries(operation.responses).find(([code]) =>
        code.startsWith('2'),
      )!;
      const schema = response.content && Object.values(response.content)[0].schema;
      const body = schema ? (schema.type === 'array' ? [] : {}) : null;
      req.flush(body, { status: Number(status), statusText: 'Success' });
      expect(next).toHaveBeenCalledWith(body);
      expect(complete).toHaveBeenCalledOnce();
    });
  }

  it('encodes user search filters, retains page zero, and omits undefined filters', () => {
    TestBed.inject(UsersService)
      .search({ q: 'Asha & team', page: 0, size: 20, status: undefined }, token)
      .subscribe();
    const req = http.expectOne((request) => request.url === 'https://api.example.com/api/v1/users');
    expect(req.request.params.get('q')).toBe('Asha & team');
    expect(req.request.params.get('page')).toBe('0');
    expect(req.request.params.get('size')).toBe('20');
    expect(req.request.params.has('status')).toBe(false);
    expect(req.request.headers.get('Authorization')).toBe(`Bearer ${token}`);
    req.flush({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
  });

  it('loads every role page for existing tables and selectors', () => {
    const next = vi.fn();
    TestBed.inject(RolesService).list(token).subscribe(next);
    const first = http.expectOne('https://api.example.com/api/v1/roles?page=0&size=100');
    first.flush({ items: [{ id: 'first' }], page: 0, totalPages: 2 });
    expect(next).not.toHaveBeenCalled();
    const second = http.expectOne('https://api.example.com/api/v1/roles?page=1&size=100');
    expect(second.request.headers.get('Authorization')).toBe(`Bearer ${token}`);
    second.flush({ items: [{ id: 'second' }], page: 1, totalPages: 2 });
    expect(next).toHaveBeenCalledExactlyOnceWith([{ id: 'first' }, { id: 'second' }]);
  });

  it('encodes role filters and preserves page zero', () => {
    TestBed.inject(RolesService)
      .listPage(
        {
          search: 'Stage & team',
          keyword: 'manager',
          status: 'DRAFT',
          page: 0,
          size: 20,
        },
        token,
      )
      .subscribe();
    const request = http.expectOne((req) => req.url === 'https://api.example.com/api/v1/roles');
    expect(request.request.params.get('search')).toBe('Stage & team');
    expect(request.request.params.get('keyword')).toBe('manager');
    expect(request.request.params.get('status')).toBe('DRAFT');
    expect(request.request.params.get('page')).toBe('0');
    request.flush({ items: [], totalPages: 0 });
  });

  it('returns an SSO navigation URL without making an HTTP call', () => {
    expect(TestBed.inject(SsoService).getLoginUrl()).toBe(
      'https://api.example.com/api/v1/auth/sso/login',
    );
    http.expectNone(() => true);
  });

  it('propagates a spent refresh token error without retrying', () => {
    const failed = vi.fn();
    TestBed.inject(AuthenticationService).refresh(refresh).subscribe({ error: failed });
    http
      .expectOne('https://api.example.com/api/v1/auth/refresh')
      .flush(
        { code: 'AUTH_INVALID_REFRESH_TOKEN', message: 'Refresh rejected' },
        { status: 400, statusText: 'Bad Request' },
      );
    expect(failed).toHaveBeenCalledWith(expect.any(HttpErrorResponse));
    expect(failed).toHaveBeenCalledWith(expect.objectContaining({ status: 400 }));
  });

  it('preserves backend permission errors without retrying', () => {
    const failed = vi.fn();
    TestBed.inject(UsersService).get('user', token).subscribe({ error: failed });
    http
      .expectOne('https://api.example.com/api/v1/users/user')
      .flush({ code: 'FORBIDDEN' }, { status: 403, statusText: 'Forbidden' });
    expect(failed).toHaveBeenCalledWith(expect.objectContaining({ status: 403 }));
  });
});
