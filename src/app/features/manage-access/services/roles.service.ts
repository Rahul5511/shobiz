import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { EMPTY, Observable, expand, map, reduce } from 'rxjs';
import { API_BASE_URL_TOKEN } from '../../../core/config/api.config';
import { apiRequestOptions } from '../../../core/utils/api-request-options';
import {
  CreateRoleRequest,
  RoleSearchParams,
  RoleSearchResponse,
  RoleView,
  UpdateRoleRequest,
} from '../models/access-api.models';

@Injectable({ providedIn: 'root' })
export class RolesService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL_TOKEN).replace(/\/+$/, '');

  listPage(query: RoleSearchParams, accessToken: string): Observable<RoleSearchResponse> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) params = params.set(key, value);
    }
    return this.http.get<RoleSearchResponse>(`${this.baseUrl}/api/v1/roles`, {
      ...apiRequestOptions(accessToken),
      params,
    });
  }

  /** Existing tables and role selectors need the complete catalog, across all pages. */
  list(accessToken: string): Observable<readonly RoleView[]> {
    return this.listPage({ page: 0, size: 100 }, accessToken).pipe(
      expand((page, index) =>
        index + 1 < (page.totalPages ?? 1)
          ? this.listPage({ page: index + 1, size: 100 }, accessToken)
          : EMPTY,
      ),
      map((page) => page.items ?? []),
      reduce((roles, items) => [...roles, ...items], [] as readonly RoleView[]),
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
