import { HttpClient } from '@angular/common/http';
import { inject, Injectable, InjectionToken } from '@angular/core';
import { Observable } from 'rxjs';
import { LoginRequest } from '../../../core/models/login/login.models';
import { API_BASE_URL } from '../../../core/config/api-config.generated';
import { ForgotPasswordRequest, LoginTokenResponse } from '../models/login.models';

/** Override in application providers when deploying against another API server. */
export const LOGIN_API_BASE_URL = new InjectionToken<string>('LOGIN_API_BASE_URL', {
  providedIn: 'root',
  factory: () => API_BASE_URL,
});

@Injectable({ providedIn: 'root' })
export class LoginService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(LOGIN_API_BASE_URL).replace(/\/+$/, '');

  /** A 202 response does not reveal whether the email is registered or an email was sent. */
  forgotPassword(request: ForgotPasswordRequest): Observable<void> {
    return this.http.post<void>(`${this.baseUrl}/api/v1/password/forgot`, request, {
      timeout: 15_000,
    });
  }

  /**
   * A supplied device ID must be 16–128 letters, digits, underscores or hyphens.
   * The caller must reuse it when refreshing this session.
   * API failures propagate as HttpErrorResponse (including 400, 401 and 429).
   */
  login(request: LoginRequest, deviceId?: string): Observable<LoginTokenResponse> {
    return this.http.post<LoginTokenResponse>(`${this.baseUrl}/api/v1/auth/login`, request, {
      headers: deviceId === undefined ? {} : { 'X-Device-Id': deviceId },
      timeout: 15_000,
    });
  }
}
