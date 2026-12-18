import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_BASE_URL_TOKEN } from '../config/api.config';
import { SessionTokens } from '../services/login/session-tokens.service';
import { authTokenInterceptor } from './auth-token.interceptor';

describe('authTokenInterceptor', () => {
  let client: HttpClient;
  let http: HttpTestingController;
  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authTokenInterceptor])),
        provideHttpClientTesting(),
        { provide: API_BASE_URL_TOKEN, useValue: 'https://api.example.com/backend/' },
      ],
    });
    client = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    http.verify();
    sessionStorage.clear();
  });

  it('attaches a token restored from session storage without a caller-supplied header', () => {
    sessionStorage.setItem('ngage-access-token', 'saved');
    client.get('https://api.example.com/backend/api/v1/me').subscribe();
    const request = http.expectOne('https://api.example.com/backend/api/v1/me');
    expect(request.request.headers.get('Authorization')).toBe('Bearer saved');
    request.flush({});
  });

  it('uses the latest token and stops attaching it after logout', () => {
    const tokens = TestBed.inject(SessionTokens);
    for (const token of ['first', 'second', null]) {
      if (token) tokens.set(token);
      else tokens.clear();
      client.get('https://api.example.com/backend/api/v1/roles').subscribe();
      const request = http.expectOne('https://api.example.com/backend/api/v1/roles');
      expect(request.request.headers.get('Authorization')).toBe(token ? `Bearer ${token}` : null);
      request.flush({});
    }
  });

  it('preserves explicit authorization used to load the newly signed-in profile', () => {
    TestBed.inject(SessionTokens).set('old');
    client
      .get('https://api.example.com/backend/api/v1/me', {
        headers: { Authorization: 'Bearer explicit' },
      })
      .subscribe();
    const request = http.expectOne('https://api.example.com/backend/api/v1/me');
    expect(request.request.headers.get('Authorization')).toBe('Bearer explicit');
    request.flush({});
  });

  it('does not leak tokens to other origins, similar paths, or assets', () => {
    TestBed.inject(SessionTokens).set('secret');
    for (const url of [
      'https://other.example.com/backend/api/v1/me',
      'https://api.example.com.evil.test/backend/api/v1/me',
      'http://api.example.com/backend/api/v1/me',
      'https://api.example.com/backend-other/api/v1/me',
      'https://api.example.com/backend/api-other/file',
      'https://api.example.com/backend/images/logo.png',
      '/images/logo.png',
    ]) {
      client.get(url).subscribe();
      const request = http.expectOne(url);
      expect(request.request.headers.has('Authorization')).toBe(false);
      request.flush({});
    }
  });

  it('shares one rotation for concurrent 401s, retries explicit headers and handles a late 401', () => {
    const tokens = TestBed.inject(SessionTokens);
    tokens.set('expired', 'refresh-1');
    const received = vi.fn();
    const urls = ['roles', 'users', 'me'].map(path => `https://api.example.com/backend/api/v1/${path}`);
    for (const url of urls) client.get(url, { headers: { Authorization: 'Bearer expired' } }).subscribe(received);
    const originals = urls.map(url => http.expectOne(url));
    originals[0].flush({}, { status: 401, statusText: 'Unauthorized' });
    originals[1].flush({}, { status: 401, statusText: 'Unauthorized' });
    const rotation = http.expectOne('https://api.example.com/backend/api/v1/auth/refresh');
    expect(rotation.request.method).toBe('POST');
    expect(rotation.request.body).toEqual({ refreshToken: 'refresh-1' });
    expect(rotation.request.headers.has('Authorization')).toBe(false);
    rotation.flush({ accessToken: 'fresh', refreshToken: 'refresh-2' });
    originals[2].flush({}, { status: 401, statusText: 'Unauthorized' });
    for (const url of urls) {
      const retry = http.expectOne(url);
      expect(retry.request.headers.get('Authorization')).toBe('Bearer fresh');
      retry.flush({});
    }
    expect(received).toHaveBeenCalledTimes(3);
    expect(tokens.refreshToken()).toBe('refresh-2');
  });

  it('clears credentials when refresh is rejected without retrying refresh', () => {
    const tokens = TestBed.inject(SessionTokens);
    tokens.set('expired', 'refresh');
    const failed = vi.fn();
    client.get('https://api.example.com/backend/api/v1/me').subscribe({ error: failed });
    http.expectOne('https://api.example.com/backend/api/v1/me').flush({}, { status: 401, statusText: 'Unauthorized' });
    http.expectOne('https://api.example.com/backend/api/v1/auth/refresh').flush({}, { status: 400, statusText: 'Bad Request' });
    expect(failed).toHaveBeenCalledOnce();
    expect(tokens.accessToken()).toBeNull();
    expect(tokens.refreshToken()).toBeNull();
  });

  it('does not restore a session when logout occurs during refresh', () => {
    const tokens = TestBed.inject(SessionTokens);
    tokens.set('expired', 'refresh');
    const failed = vi.fn();
    client.get('https://api.example.com/backend/api/v1/me').subscribe({ error: failed });
    http.expectOne('https://api.example.com/backend/api/v1/me').flush({}, { status: 401, statusText: 'Unauthorized' });
    const rotation = http.expectOne('https://api.example.com/backend/api/v1/auth/refresh');
    tokens.clear();
    rotation.flush({ accessToken: 'fresh', refreshToken: 'new-refresh' });
    expect(tokens.accessToken()).toBeNull();
    expect(failed).toHaveBeenCalledOnce();
  });

  it('retries only once and ends the session if the new access token is rejected', () => {
    const tokens = TestBed.inject(SessionTokens);
    tokens.set('expired', 'refresh');
    const failed = vi.fn();
    const url = 'https://api.example.com/backend/api/v1/me';
    client.get(url).subscribe({ error: failed });
    http.expectOne(url).flush({}, { status: 401, statusText: 'Unauthorized' });
    http.expectOne('https://api.example.com/backend/api/v1/auth/refresh').flush({ accessToken: 'fresh', refreshToken: 'new-refresh' });
    http.expectOne(url).flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(tokens.accessToken()).toBeNull();
    expect(failed).toHaveBeenCalledOnce();
  });

  it('does not refresh rejected sign-ins, forbidden requests or third-party requests', () => {
    const tokens = TestBed.inject(SessionTokens);
    tokens.set('access', 'refresh');
    for (const [url, status] of [
      ['https://api.example.com/backend/api/v1/auth/login', 401],
      ['https://api.example.com/backend/api/v1/roles', 403],
      ['https://other.example.com/api/v1/me', 401],
    ] as const) {
      client.get(url).subscribe({ error: () => {} });
      http.expectOne(url).flush({}, { status, statusText: 'Denied' });
    }
    expect(tokens.accessToken()).toBe('access');
  });
});
