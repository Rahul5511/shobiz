import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL_TOKEN } from '../../../core/config/api.config';
import { apiRequestOptions } from '../../../core/utils/api-request-options';
import {
  ActivationRequest,
  ChallengeIdResponse,
  LogoutRequest,
  OtpRequest,
  OtpVerifyRequest,
  RefreshRequest,
} from '../models/authentication.models';
import { LoginTokenResponse } from '../models/login.models';

/** API adapter only; does not change the current session or persist tokens. */
@Injectable({ providedIn: 'root' })
export class AuthenticationService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL_TOKEN).replace(/\/+$/, '');

  /** Single-use token rotation. Reuse the sign-in device ID; do not retry or call concurrently. */
  refresh(request: RefreshRequest, deviceId?: string): Observable<LoginTokenResponse> {
    return this.http.post<LoginTokenResponse>(
      `${this.baseUrl}/api/v1/auth/refresh`,
      request,
      apiRequestOptions(undefined, deviceId),
    );
  }

  logout(request: LogoutRequest): Observable<void> {
    return this.http.post<void>(`${this.baseUrl}/api/v1/auth/logout`, request, apiRequestOptions());
  }

  /** Accepted does not imply a matching account or successful SMS delivery. */
  requestOtp(request: OtpRequest): Observable<ChallengeIdResponse> {
    return this.http.post<ChallengeIdResponse>(
      `${this.baseUrl}/api/v1/auth/otp/request`,
      request,
      apiRequestOptions(),
    );
  }

  verifyOtp(request: OtpVerifyRequest, deviceId?: string): Observable<LoginTokenResponse> {
    return this.http.post<LoginTokenResponse>(
      `${this.baseUrl}/api/v1/auth/otp/verify`,
      request,
      apiRequestOptions(undefined, deviceId),
    );
  }

  activate(request: ActivationRequest, deviceId?: string): Observable<LoginTokenResponse> {
    return this.http.post<LoginTokenResponse>(
      `${this.baseUrl}/api/v1/activation`,
      request,
      apiRequestOptions(undefined, deviceId),
    );
  }
}
