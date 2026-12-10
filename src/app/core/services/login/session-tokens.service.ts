import { Injectable, signal } from '@angular/core';

const ACCESS_TOKEN_KEY = 'ngage-access-token';

/** Access tokens persist for this browser tab; logout removes the stored token. */
@Injectable({ providedIn: 'root' })
export class SessionTokens {
  private readonly token = signal<string | null>(this.readStoredToken());
  readonly accessToken = this.token.asReadonly();

  set(accessToken: string): void {
    this.token.set(accessToken);
    try {
      sessionStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
    } catch {
      // Keep the active in-memory session usable when browser storage is unavailable.
    }
  }

  clear(): void {
    this.token.set(null);
    try {
      sessionStorage.removeItem(ACCESS_TOKEN_KEY);
    } catch {
      // Storage may be disabled by the browser.
    }
  }

  requireAccessToken(): string {
    const token = this.token();
    if (!token) throw new Error('Your session has ended. Please sign in again.');
    return token;
  }

  private readStoredToken(): string | null {
    try {
      return sessionStorage.getItem(ACCESS_TOKEN_KEY) || null;
    } catch {
      return null;
    }
  }
}
