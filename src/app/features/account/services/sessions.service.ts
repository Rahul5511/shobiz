import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL_TOKEN } from '../../../core/config/api.config';
import { apiRequestOptions } from '../../../core/utils/api-request-options';
import { SessionView } from '../models/account-api.models';

@Injectable({ providedIn: 'root' })
export class SessionsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL_TOKEN).replace(/\/+$/, '');

  list(accessToken: string): Observable<readonly SessionView[]> {
    return this.http.get<readonly SessionView[]>(
      `${this.baseUrl}/api/v1/me/sessions`,
      apiRequestOptions(accessToken),
    );
  }

  /** Revoked sessions cannot refresh; issued access tokens remain valid until expiry. */
  endOthers(accessToken: string): Observable<void> {
    return this.http.delete<void>(
      `${this.baseUrl}/api/v1/me/sessions`,
      apiRequestOptions(accessToken),
    );
  }

  end(sessionId: string, accessToken: string): Observable<void> {
    return this.http.delete<void>(
      `${this.baseUrl}/api/v1/me/sessions/${encodeURIComponent(sessionId)}`,
      apiRequestOptions(accessToken),
    );
  }
}
