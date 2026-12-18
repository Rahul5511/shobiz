import { Injectable, signal } from '@angular/core';

const ACCESS_TOKEN_KEY = 'ngage-access-token';
const REFRESH_TOKEN_KEY = 'ngage-refresh-token';

/** Tokens persist for this browser tab; logout removes both credentials. */
@Injectable({ providedIn: 'root' })
export class SessionTokens {
  private readonly token = signal<string | null>(this.readStoredToken());
  readonly accessToken = this.token.asReadonly();
  private readonly refresh = signal<string | null>(this.readStoredToken(REFRESH_TOKEN_KEY));
  readonly refreshToken = this.refresh.asReadonly();
  private generation = 0;
  get revision(): number { return this.generation; }

  set(accessToken: string, refreshToken?: string, rotation = false): void {
    if (!rotation) this.generation++;
    this.token.set(accessToken);
    this.refresh.set(refreshToken || null);
    try {
      sessionStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
      if (refreshToken) sessionStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
      else sessionStorage.removeItem(REFRESH_TOKEN_KEY);
    } catch {
      // Keep the active in-memory session usable when browser storage is unavailable.
    }
  }

  clear(): void {
    this.generation++;
    this.token.set(null);
    this.refresh.set(null);
    try {
      sessionStorage.removeItem(ACCESS_TOKEN_KEY);
      sessionStorage.removeItem(REFRESH_TOKEN_KEY);
    } catch {
      // Storage may be disabled by the browser.
    }
  }

  requireAccessToken(): string {
    const token = this.token();
    if (!token) throw new Error('Your session has ended. Please sign in again.');
    return token;
  }

  private readStoredToken(key = ACCESS_TOKEN_KEY): string | null {
    try {
      return sessionStorage.getItem(key) || null;
    } catch {
      return null;
    }
  }
}
