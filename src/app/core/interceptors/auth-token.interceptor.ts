import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, of, switchMap, throwError } from 'rxjs';
import { inject } from '@angular/core';
import { API_BASE_URL_TOKEN } from '../config/api.config';
import { SessionTokens } from '../services/login/session-tokens.service';
import { TokenRefresh } from '../services/login/token-refresh.service';

/** Attach credentials only to API endpoints under the configured backend base URL. */
export const authTokenInterceptor: HttpInterceptorFn = (request, next) => {
  const baseUrl = inject(API_BASE_URL_TOKEN);
  const document = inject(DOCUMENT);
  const tokens = inject(SessionTokens);
  const refresh = inject(TokenRefresh);

  let isApiRequest = false;
  let isPublicAuth = false;
  try {
    const api = new URL(baseUrl.replace(/\/+$/, '') + '/api/', document.baseURI);
    const target = new URL(request.url, document.baseURI);
    isApiRequest = target.origin === api.origin && target.pathname.startsWith(api.pathname);
    const path = target.pathname.slice(api.pathname.length);
    isPublicAuth = path.startsWith('v1/auth/') || path === 'v1/activation' || path.startsWith('v1/password/');
  } catch {
    return next(request);
  }

  const token = tokens.accessToken();
  const authenticated = isApiRequest && !isPublicAuth && token && !request.headers.has('Authorization')
    ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request;
  const sentAuthorization = authenticated.headers.get('Authorization');
  const revision = tokens.revision;
  return next(authenticated).pipe(catchError(error => {
    if (!(error instanceof HttpErrorResponse) || error.status !== 401 || !isApiRequest ||
        isPublicAuth || !token || sentAuthorization !== `Bearer ${token}`) {
      return throwError(() => error);
    }
    const current = tokens.accessToken();
    // A late 401 can arrive after another request has already rotated the token.
    // Only reuse it for this session, never after logout or a different login.
    if (tokens.revision !== revision) return throwError(() => error);
    if (!tokens.refreshToken()) {
      tokens.clear();
      return throwError(() => error);
    }
    return (current && current !== token ? of(current) : refresh.refresh()).pipe(
      switchMap(accessToken => next(request.clone({ setHeaders: { Authorization: `Bearer ${accessToken}` } })).pipe(
        catchError(retryError => {
          if (retryError instanceof HttpErrorResponse && retryError.status === 401 && tokens.accessToken() === accessToken) tokens.clear();
          return throwError(() => retryError);
        }),
      )),
    );
  }));
};
