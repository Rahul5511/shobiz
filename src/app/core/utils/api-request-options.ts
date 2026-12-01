import { HttpHeaders } from '@angular/common/http';

/** Used only for calls to the configured API. No storage, refresh or retries. */
export function apiRequestOptions(accessToken?: string, deviceId?: string) {
  let headers = new HttpHeaders();
  if (accessToken) headers = headers.set('Authorization', `Bearer ${accessToken}`);
  if (deviceId !== undefined) headers = headers.set('X-Device-Id', deviceId);
  return { headers, timeout: 15_000 };
}
