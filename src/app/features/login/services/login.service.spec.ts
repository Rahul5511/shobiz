import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { LOGIN_API_BASE_URL, LoginService } from './login.service';

describe('LoginService API', () => {
  let service: LoginService;
  let http: HttpTestingController;
  const credentials = { email: 'user@example.com', password: 'test-password' };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LOGIN_API_BASE_URL, useValue: 'https://api.example.com/' },
      ],
    });
    service = TestBed.inject(LoginService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('accepts an empty 202 response for a password reset request', () => {
    const completed = vi.fn();
    service.forgotPassword({ email: credentials.email }).subscribe({ complete: completed });
    const request = http.expectOne('https://api.example.com/api/v1/password/forgot');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ email: credentials.email });
    request.flush(null, { status: 202, statusText: 'Accepted' });
    expect(completed).toHaveBeenCalledOnce();
  });

  it('propagates password reset rate limits without retrying', () => {
    const failed = vi.fn();
    service.forgotPassword({ email: credentials.email }).subscribe({ error: failed });
    const request = http.expectOne('https://api.example.com/api/v1/password/forgot');
    request.flush(null, { status: 429, statusText: 'Too Many Requests' });
    expect(failed).toHaveBeenCalledWith(expect.objectContaining({ status: 429 }));
  });

  it('posts credentials and returns the token response', () => {
    const tokens = {
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      tokenType: 'Bearer',
      expiresIn: 600,
    };
    const received = vi.fn();
    service.login(credentials).subscribe(received);
    const request = http.expectOne('https://api.example.com/api/v1/auth/login');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(credentials);
    expect(request.request.headers.has('X-Device-Id')).toBe(false);
    request.flush(tokens);
    expect(received).toHaveBeenCalledWith(tokens);
  });

  it('includes the optional device ID and propagates rejected credentials without retrying', () => {
    const failed = vi.fn();
    service.login(credentials, 'browser-device-123').subscribe({ error: failed });
    const request = http.expectOne('https://api.example.com/api/v1/auth/login');
    expect(request.request.headers.get('X-Device-Id')).toBe('browser-device-123');
    request.flush(
      { code: 'AUTH_INVALID_CREDENTIALS' },
      { status: 401, statusText: 'Unauthorized' },
    );
    expect(failed).toHaveBeenCalledWith(expect.objectContaining({ status: 401 }));
  });
});
