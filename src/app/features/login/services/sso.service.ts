import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL_TOKEN } from '../../../core/config/api.config';
import { apiRequestOptions } from '../../../core/utils/api-request-options';
import { ExchangeRequest } from '../models/authentication.models';
import { LoginTokenResponse } from '../models/login.models';

@Injectable({ providedIn: 'root' })
export class SsoService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL_TOKEN).replace(/\/+$/, '');

  /** Navigate the browser to this URL when integrating SSO; do not fetch it via HttpClient. */
  getLoginUrl(): string {
    return `${this.baseUrl}/api/v1/auth/sso/login`;
  }

  /** The provider calls /api/v1/auth/sso/callback on the backend, not this client. */
  exchange(request: ExchangeRequest, deviceId?: string): Observable<LoginTokenResponse> {
    return this.http.post<LoginTokenResponse>(
      `${this.baseUrl}/api/v1/auth/sso/exchange`,
      request,
      apiRequestOptions(undefined, deviceId),
    );
  }
}
