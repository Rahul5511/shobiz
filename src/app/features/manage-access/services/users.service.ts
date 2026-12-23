import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { API_BASE_URL_TOKEN } from '../../../core/config/api.config';
import { apiRequestOptions } from '../../../core/utils/api-request-options';
import {
  ChangeUserStatusRequest,
  CreatedUserResponse,
  CreateUserRequest,
  UpdateUserRequest,
  UserSearchParams,
  UserSearchResponse,
  UserSecurityResponse,
} from '../models/access-api.models';

@Injectable({ providedIn: 'root' })
export class UsersService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL_TOKEN).replace(/\/+$/, '');

  search(query: UserSearchParams, accessToken: string): Observable<UserSearchResponse> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null) params = params.set(key, value);
    }
    return this.http.get<UserSearchResponse>(`${this.baseUrl}/api/v1/users`, {
      ...apiRequestOptions(accessToken),
      params,
    });
  }

  get(userId: string, accessToken: string): Observable<UserSecurityResponse> {
    return this.http.get<UserSecurityResponse>(
      `${this.baseUrl}/api/v1/users/${encodeURIComponent(userId)}`,
      apiRequestOptions(accessToken),
    );
  }

  /** Creates a pending account and asks the backend to email its activation link. */
  create(request: CreateUserRequest, accessToken: string): Observable<CreatedUserResponse> {
    if (!this.hasSingleRole(request.roleIds))
      return throwError(() => new Error('Select exactly one role.'));
    return this.http.post<CreatedUserResponse>(
      `${this.baseUrl}/api/v1/users`,
      request,
      apiRequestOptions(accessToken),
    );
  }

  update(userId: string, request: UpdateUserRequest, accessToken: string): Observable<void> {
    if (!this.hasSingleRole(request.roleIds))
      return throwError(() => new Error('Select exactly one role.'));
    return this.http.put<void>(
      `${this.baseUrl}/api/v1/users/${encodeURIComponent(userId)}`,
      request,
      apiRequestOptions(accessToken),
    );
  }

  changeStatus(
    userId: string,
    request: ChangeUserStatusRequest,
    accessToken: string,
  ): Observable<void> {
    return this.http.put<void>(
      `${this.baseUrl}/api/v1/users/${encodeURIComponent(userId)}/status`,
      request,
      apiRequestOptions(accessToken),
    );
  }

  private hasSingleRole(roleIds: readonly string[]): boolean {
    return Array.isArray(roleIds) && roleIds.length === 1 &&
      typeof roleIds[0] === 'string' && !!roleIds[0].trim();
  }
}
