import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL_TOKEN } from '../../../core/config/api.config';
import { apiRequestOptions } from '../../../core/utils/api-request-options';
import { CreateRoleRequest, RoleView, UpdateRoleRequest } from '../models/access-api.models';

@Injectable({ providedIn: 'root' })
export class RolesService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL_TOKEN).replace(/\/+$/, '');

  list(accessToken: string): Observable<readonly RoleView[]> {
    return this.http.get<readonly RoleView[]>(
      `${this.baseUrl}/api/v1/roles`,
      apiRequestOptions(accessToken),
    );
  }

  get(roleId: string, accessToken: string): Observable<RoleView> {
    return this.http.get<RoleView>(
      `${this.baseUrl}/api/v1/roles/${encodeURIComponent(roleId)}`,
      apiRequestOptions(accessToken),
    );
  }

  create(request: CreateRoleRequest, accessToken: string): Observable<RoleView> {
    return this.http.post<RoleView>(
      `${this.baseUrl}/api/v1/roles`,
      request,
      apiRequestOptions(accessToken),
    );
  }

  update(roleId: string, request: UpdateRoleRequest, accessToken: string): Observable<RoleView> {
    return this.http.put<RoleView>(
      `${this.baseUrl}/api/v1/roles/${encodeURIComponent(roleId)}`,
      request,
      apiRequestOptions(accessToken),
    );
  }

  delete(roleId: string, accessToken: string): Observable<void> {
    return this.http.delete<void>(
      `${this.baseUrl}/api/v1/roles/${encodeURIComponent(roleId)}`,
      apiRequestOptions(accessToken),
    );
  }
}
