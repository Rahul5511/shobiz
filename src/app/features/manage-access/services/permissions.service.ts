import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL_TOKEN } from '../../../core/config/api.config';
import { apiRequestOptions } from '../../../core/utils/api-request-options';
import { PermissionView } from '../models/access-api.models';

@Injectable({ providedIn: 'root' })
export class PermissionsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL_TOKEN).replace(/\/+$/, '');

  list(accessToken: string): Observable<readonly PermissionView[]> {
    return this.http.get<readonly PermissionView[]>(
      `${this.baseUrl}/api/v1/permissions`,
      apiRequestOptions(accessToken),
    );
  }
}
