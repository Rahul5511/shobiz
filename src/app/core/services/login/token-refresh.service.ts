import { inject, Injectable } from '@angular/core';
import { catchError, defer, finalize, map, Observable, shareReplay, throwError } from 'rxjs';
import { AuthenticationService } from '../../../features/login/services/authentication.service';
import { SessionTokens } from './session-tokens.service';

/** Refresh tokens are single-use: every caller shares the same rotation. */
@Injectable({ providedIn: 'root' })
export class TokenRefresh {
  private readonly api = inject(AuthenticationService);
  private readonly tokens = inject(SessionTokens);
  private pending?: Observable<string>;

  refresh(): Observable<string> {
    if (this.pending) return this.pending;
    const refreshToken = this.tokens.refreshToken();
    const revision = this.tokens.revision;
    if (!refreshToken) return throwError(() => new Error('Your session has ended. Please sign in again.'));
    const request = defer(() => this.api.refresh({ refreshToken })).pipe(
      map(response => {
        if (this.tokens.revision !== revision) throw new Error('The session changed while refreshing.');
        if (!response.accessToken || !response.refreshToken) throw new Error('Incomplete refresh response.');
        this.tokens.set(response.accessToken, response.refreshToken, true);
        return response.accessToken;
      }),
      catchError(error => {
        if (this.tokens.revision === revision) this.tokens.clear();
        return throwError(() => error);
      }),
      finalize(() => { if (this.pending === request) this.pending = undefined; }),
      // Finish rotation even if a page cancels its request: the old token may be spent.
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    this.pending = request;
    return request;
  }
}
