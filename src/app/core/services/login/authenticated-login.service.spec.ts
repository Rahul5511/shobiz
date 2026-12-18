import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_BASE_URL_TOKEN } from '../../config/api.config';
import { AuthApiError } from '../../models/login/login.models';
import { AuthenticatedLoginService } from './authenticated-login.service';
import { SessionTokens } from './session-tokens.service';

beforeEach(() => sessionStorage.clear());
afterEach(() => sessionStorage.clear());

describe('AuthenticatedLoginService', () => {
  let service: AuthenticatedLoginService;
  let http: HttpTestingController;
  const credentials = { email: 'user@example.com', password: 'password' };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL_TOKEN, useValue: 'https://api.example.com' },
      ],
    });
    service = TestBed.inject(AuthenticatedLoginService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads the profile with the returned bearer token before authenticating', () => {
    const received = vi.fn();
    service.login(credentials).subscribe(received);
    const login = http.expectOne('https://api.example.com/api/v1/auth/login');
    expect(login.request.method).toBe('POST');
    expect(login.request.body).toEqual(credentials);
    login.flush({
      accessToken: 'access',
      refreshToken: 'refresh',
      tokenType: 'Bearer',
      expiresIn: 900,
    });
    expect(received).not.toHaveBeenCalled();
    expect(TestBed.inject(SessionTokens).accessToken()).toBeNull();
    const profile = http.expectOne('https://api.example.com/api/v1/me');
    expect(profile.request.headers.get('Authorization')).toBe('Bearer access');
    profile.flush({ id: '1', email: credentials.email, name: 'User', roles: ['ADMIN'] });
    expect(TestBed.inject(SessionTokens).accessToken()).toBe('access');
    expect(TestBed.inject(SessionTokens).refreshToken()).toBe('refresh');
    expect(received).toHaveBeenCalledWith({
      id: '1',
      email: credentials.email,
      name: 'User',
      roles: ['ADMIN'],
      role: 'ADMIN',
    });
  });

  it('maps rejected credentials to the existing login error', () => {
    const failed = vi.fn();
    service.login(credentials).subscribe({ error: failed });
    http
      .expectOne('https://api.example.com/api/v1/auth/login')
      .flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(failed).toHaveBeenCalledWith(new AuthApiError('invalid-credentials'));
    http.expectNone('https://api.example.com/api/v1/me');
  });

  it('does not authenticate when the profile cannot be loaded', () => {
    const received = vi.fn();
    const failed = vi.fn();
    service.login(credentials).subscribe({ next: received, error: failed });
    http.expectOne('https://api.example.com/api/v1/auth/login').flush({ accessToken: 'access' });
    http
      .expectOne('https://api.example.com/api/v1/me')
      .flush({}, { status: 500, statusText: 'Server Error' });
    expect(received).not.toHaveBeenCalled();
    expect(failed).toHaveBeenCalledOnce();
  });
});
