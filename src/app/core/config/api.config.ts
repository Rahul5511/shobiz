import { InjectionToken } from '@angular/core';
import { API_BASE_URL } from './api-config.generated';

/** Public API origin/base path supplied by the build environment. */
export const API_BASE_URL_TOKEN = new InjectionToken<string>('API_BASE_URL', {
  providedIn: 'root',
  factory: () => API_BASE_URL,
});
