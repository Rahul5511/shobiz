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
});
