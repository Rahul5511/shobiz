import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, switchMap, throwError } from 'rxjs';
import { MeResponse } from '../../../features/account/models/account-api.models';
import { SessionTokens } from './session-tokens.service';
import { AccountService } from '../../../features/account/services/account.service';
import { LoginService } from '../../../features/login/services/login.service';
import { AuthApiError, AuthUser, LoginRequest } from '../../models/login/login.models';

/** Resolves the workspace identity using the authenticated profile endpoint. */
@Injectable({ providedIn: 'root' })
export class AuthenticatedLoginService {
  private readonly loginApi = inject(LoginService);
  private readonly accountApi = inject(AccountService);
  private readonly tokens = inject(SessionTokens);

  login(request: LoginRequest): Observable<AuthUser> {
    return this.loginApi.login(request).pipe(
      switchMap((tokens) => {
        if (!tokens.accessToken) throw new Error('Login response is missing an access token.');
        return this.accountApi
          .getMe(tokens.accessToken)
          .pipe(map((profile) => ({ profile, accessToken: tokens.accessToken })));
      }),
      map(({ profile, accessToken }) => {
        if (!profile.id || !profile.email) throw new Error('Incomplete account profile.');
        this.tokens.set(accessToken);
        return this.identity(profile);
      }),
      catchError((error: unknown) =>
        throwError(() =>
          error instanceof HttpErrorResponse && error.status === 401
            ? new AuthApiError('invalid-credentials')
            : error,
        ),
      ),
    );
  }

  restore(accessToken: string): Observable<AuthUser> {
    return this.accountApi.getMe(accessToken).pipe(map((profile) => this.identity(profile)));
  }

  private identity(profile: MeResponse): AuthUser {
    if (!profile.id || !profile.email) throw new Error('Incomplete account profile.');
    const roles = profile.roles ?? [];
    return {
      id: profile.id,
      email: profile.email,
      name: profile.name || profile.email,
      roles,
      role: roles.length === 1 ? roles[0] : undefined,
    };
  }
}
