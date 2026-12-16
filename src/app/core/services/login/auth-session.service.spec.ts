import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { API_BASE_URL_TOKEN } from '../../config/api.config';
import { DEMO_CREDENTIALS, LoginService } from './login.service';
import { AuthenticatedLoginService } from './authenticated-login.service';
import { AuthSession } from './auth-session.service';
import { SessionTokens } from './session-tokens.service';
import { AuthApiError, AuthUser } from '../../models/login/login.models';

beforeEach(() => sessionStorage.clear());
afterEach(() => sessionStorage.clear());

describe('AuthSession', () => {
  let session: AuthSession;
  let response: Subject<AuthUser>;
  let api: { login: ReturnType<typeof vi.fn> };
  const user: AuthUser = { id: '1', name: 'Test Organiser', email: DEMO_CREDENTIALS.email };

  beforeEach(() => {
    response = new Subject<AuthUser>();
    api = { login: vi.fn(() => response.asObservable()) };
    TestBed.configureTestingModule({
      providers: [{ provide: AuthenticatedLoginService, useValue: api }],
    });
    session = TestBed.inject(AuthSession);
  });

  afterEach(() => vi.useRealTimers());

  it('starts anonymous and authenticates only after the API responds', () => {
    expect(session.status()).toBe('anonymous');
    expect(session.isAuthenticated()).toBe(false);
    session.login(DEMO_CREDENTIALS).subscribe();
    expect(session.status()).toBe('authenticating');
    expect(session.user()).toBeNull();
    response.next(user);
    expect(session.status()).toBe('authenticated');
    expect(session.user()).toEqual(user);
  });

  it('rejects duplicate pending requests without disturbing the first request', () => {
    session.login(DEMO_CREDENTIALS).subscribe();
    const error = vi.fn();
    session.login(DEMO_CREDENTIALS).subscribe({ error });
    expect(api.login).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith(new AuthApiError('request-in-progress'));
    expect(session.status()).toBe('authenticating');
    response.next(user);
    expect(session.isAuthenticated()).toBe(true);
  });

  it('fails closed after a failed login and allows a retry', () => {
    session.login(DEMO_CREDENTIALS).subscribe({ error: () => undefined });
    response.error(new AuthApiError('invalid-credentials'));
    expect(session.status()).toBe('failed');
    expect(session.user()).toBeNull();
    expect(session.isAuthenticated()).toBe(false);
    response = new Subject<AuthUser>();
    session.login(DEMO_CREDENTIALS).subscribe();
    response.next(user);
    expect(session.isAuthenticated()).toBe(true);
  });

  it('clears the identity on logout', () => {
    session.login(DEMO_CREDENTIALS).subscribe();
    response.next(user);
    TestBed.inject(SessionTokens).set('access-token');
    session.logout();
    expect(TestBed.inject(SessionTokens).accessToken()).toBeNull();
    expect(session.status()).toBe('anonymous');
    expect(session.user()).toBeNull();
    expect(session.isAuthenticated()).toBe(false);
  });

  it('cancels a pending request on logout so a late response cannot restore the session', () => {
    session.login(DEMO_CREDENTIALS).subscribe();
    session.logout();
    response.next(user);
    expect(response.observed).toBe(false);
    expect(session.isAuthenticated()).toBe(false);
    expect(session.user()).toBeNull();
  });

  it('returns to anonymous when the login page cancels its request', () => {
    const subscription = session.login(DEMO_CREDENTIALS).subscribe();
    subscription.unsubscribe();
    expect(response.observed).toBe(false);
    expect(session.status()).toBe('anonymous');
  });

  it('bounds a stalled API request without retrying it', async () => {
    vi.useFakeTimers();
    const error = vi.fn();
    session.login(DEMO_CREDENTIALS).subscribe({ error });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(error).toHaveBeenCalledTimes(1);
    expect(session.status()).toBe('failed');
    expect(response.observed).toBe(false);
    expect(api.login).toHaveBeenCalledTimes(1);
  });
});

describe('AuthSession API sign-in', () => {
  it('uses login and profile APIs, retains the token, and bypasses demo authentication', () => {
    const demoLogin = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL_TOKEN, useValue: 'https://api.example.com' },
        { provide: LoginService, useValue: { login: demoLogin } },
      ],
    });
    const session = TestBed.inject(AuthSession);
    const http = TestBed.inject(HttpTestingController);
    const received = vi.fn();
    session.login(DEMO_CREDENTIALS).subscribe(received);
    const login = http.expectOne('https://api.example.com/api/v1/auth/login');
    expect(login.request.method).toBe('POST');
    expect(login.request.body).toEqual(DEMO_CREDENTIALS);
    login.flush({ accessToken: 'backend-token' });
    expect(session.isAuthenticated()).toBe(false);
    const profile = http.expectOne('https://api.example.com/api/v1/me');
    expect(profile.request.headers.get('Authorization')).toBe('Bearer backend-token');
    profile.flush({ id: 'backend-user', email: DEMO_CREDENTIALS.email, roles: ['PLATFORM_ADMIN'] });
    expect(session.isAuthenticated()).toBe(true);
    expect(session.user()?.id).toBe('backend-user');
    expect(received).toHaveBeenCalledOnce();
    expect(demoLogin).not.toHaveBeenCalled();
    expect(TestBed.inject(SessionTokens).accessToken()).toBe('backend-token');
    http.verify();
  });
});

describe('AuthSession restoration after a page refresh', () => {
  let session: AuthSession;
  let http: HttpTestingController;
  let tokens: SessionTokens;
  beforeEach(() => {
    sessionStorage.setItem('ngage-access-token', 'saved-access-token');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL_TOKEN, useValue: 'https://api.example.com' },
      ],
    });
    session = TestBed.inject(AuthSession);
    tokens = TestBed.inject(SessionTokens);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  it('restores current identity and roles from the server and shares one pending request', async () => {
    const first = session.restore();
    expect(session.restore()).toBe(first);
    expect(session.isAuthenticated()).toBe(false);
    const profile = http.expectOne('https://api.example.com/api/v1/me');
    expect(profile.request.headers.get('Authorization')).toBe('Bearer saved-access-token');
    profile.flush({ id: 'user-id', email: 'admin@example.com', roles: ['PLATFORM_ADMIN'] });
    await first;
    expect(session.isAuthenticated()).toBe(true);
    expect(session.user()?.roles).toEqual(['PLATFORM_ADMIN']);
    expect(tokens.accessToken()).toBe('saved-access-token');
    await session.restore();
    http.expectNone(() => true);
  });

  it('makes no request without a saved token', async () => {
    tokens.clear();
    await session.restore();
    expect(session.isAuthenticated()).toBe(false);
    http.expectNone(() => true);
  });

  it('clears expired tokens and allows startup to finish anonymously', async () => {
    const restoring = session.restore();
    http
      .expectOne('https://api.example.com/api/v1/me')
      .flush({}, { status: 401, statusText: 'Unauthorized' });
    await restoring;
    expect(session.status()).toBe('anonymous');
    expect(session.user()).toBeNull();
    expect(tokens.accessToken()).toBeNull();
    expect(sessionStorage.getItem('ngage-access-token')).toBeNull();
  });

  it('rejects an incomplete saved-session profile', async () => {
    const restoring = session.restore();
    http.expectOne('https://api.example.com/api/v1/me').flush({ roles: ['PLATFORM_ADMIN'] });
    await restoring;
    expect(session.isAuthenticated()).toBe(false);
    expect(tokens.accessToken()).toBeNull();
  });

  it('prevents an outstanding restoration from signing the user back in after logout', async () => {
    const restoring = session.restore();
    const request = http.expectOne('https://api.example.com/api/v1/me');
    session.logout();
    await restoring;
    expect(request.cancelled).toBe(true);
    expect(session.isAuthenticated()).toBe(false);
    expect(tokens.accessToken()).toBeNull();
  });

  it('bounds a stalled restoration so startup cannot wait indefinitely', async () => {
    vi.useFakeTimers();
    const restoring = session.restore();
    const request = http.expectOne('https://api.example.com/api/v1/me');
    await vi.advanceTimersByTimeAsync(10_000);
    await restoring;
    expect(request.cancelled).toBe(true);
    expect(session.status()).toBe('anonymous');
    expect(tokens.accessToken()).toBeNull();
  });
});
