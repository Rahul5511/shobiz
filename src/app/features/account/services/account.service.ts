import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL_TOKEN } from '../../../core/config/api.config';
import { apiRequestOptions } from '../../../core/utils/api-request-options';
import { ChangePasswordRequest, MeResponse } from '../models/account-api.models';

@Injectable({ providedIn: 'root' })
export class AccountService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL_TOKEN).replace(/\/+$/, '');

  getMe(accessToken: string): Observable<MeResponse> {
    return this.http.get<MeResponse>(`${this.baseUrl}/api/v1/me`, apiRequestOptions(accessToken));
  }

  changePassword(request: ChangePasswordRequest, accessToken: string): Observable<void> {
    return this.http.put<void>(
      `${this.baseUrl}/api/v1/password`,
      request,
      apiRequestOptions(accessToken),
    );
  }
}
