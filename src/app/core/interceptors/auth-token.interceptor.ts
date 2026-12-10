import { DOCUMENT } from '@angular/common';
import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { API_BASE_URL_TOKEN } from '../config/api.config';
import { SessionTokens } from '../services/login/session-tokens.service';

/** Attach credentials only to API endpoints under the configured backend base URL. */
export const authTokenInterceptor: HttpInterceptorFn = (request, next) => {
  const baseUrl = inject(API_BASE_URL_TOKEN);
  const document = inject(DOCUMENT);
  const tokens = inject(SessionTokens);
  if (request.headers.has('Authorization')) return next(request);

  let isApiRequest = false;
  try {
    const api = new URL(baseUrl.replace(/\/+$/, '') + '/api/', document.baseURI);
    const target = new URL(request.url, document.baseURI);
    isApiRequest = target.origin === api.origin && target.pathname.startsWith(api.pathname);
  } catch {
    return next(request);
  }

  const token = tokens.accessToken();
  return next(
    isApiRequest && token
      ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
      : request,
  );
};
