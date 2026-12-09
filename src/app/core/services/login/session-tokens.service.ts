import { Injectable, signal } from '@angular/core';

/** Credentials live only in memory and are cleared with the session. */
@Injectable({ providedIn: 'root' })
export class SessionTokens {
  private readonly token = signal<string | null>(null);
  readonly accessToken = this.token.asReadonly();

  set(accessToken: string): void {
    this.token.set(accessToken);
  }

  clear(): void {
    this.token.set(null);
  }

  requireAccessToken(): string {
    const token = this.token();
    if (!token) throw new Error('Your session has ended. Please sign in again.');
    return token;
  }
}
