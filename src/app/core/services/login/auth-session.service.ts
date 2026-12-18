import { computed, effect, inject, Injectable, signal } from '@angular/core';
import {
  catchError,
  firstValueFrom,
  map,
  of,
  defer,
  finalize,
  Observable,
  Subject,
  take,
  takeUntil,
  tap,
  throwError,
  timeout,
} from 'rxjs';
import { AuthenticatedLoginService } from './authenticated-login.service';
import { SessionTokens } from './session-tokens.service';
import {
  AuthApiError,
  AuthUser,
  LoginRequest,
  SessionStatus,
} from '../../models/login/login.models';

@Injectable({ providedIn: 'root' })
export class AuthSession {
  private readonly api = inject(AuthenticatedLoginService);
  private readonly tokens = inject(SessionTokens);
  private readonly currentUser = signal<AuthUser | null>(null);
  private readonly currentStatus = signal<SessionStatus>('anonymous');
  private readonly logoutRequested = new Subject<void>();

  private restoration: Promise<void> | undefined;

  constructor() {
    effect(() => {
      if (!this.tokens.accessToken() && this.currentStatus() === 'authenticated') {
        this.currentUser.set(null);
        this.currentStatus.set('anonymous');
      }
    });
  }

  readonly user = this.currentUser.asReadonly();
  readonly status = this.currentStatus.asReadonly();
  readonly isAuthenticated = computed(
    () => this.status() === 'authenticated' && this.user() !== null,
  );

  /** Validate the tab's saved token before the router evaluates access guards. */
  restore(): Promise<void> {
    if (this.restoration) return this.restoration;
    const token = this.tokens.accessToken();
    if (!token || this.status() !== 'anonymous') return Promise.resolve();
    this.currentStatus.set('authenticating');
    this.restoration = firstValueFrom(
      defer(() => this.api.restore(token)).pipe(
        timeout(10_000),
        take(1),
        takeUntil(this.logoutRequested),
        tap((user) => {
          this.currentUser.set(user);
          this.currentStatus.set('authenticated');
        }),
        map(() => undefined),
        catchError(() => {
          this.tokens.clear();
          this.currentUser.set(null);
          this.currentStatus.set('anonymous');
          return of(undefined);
        }),
        finalize(() => {
          if (this.status() === 'authenticating') this.currentStatus.set('anonymous');
        }),
      ),
      { defaultValue: undefined },
    ).finally(() => {
      this.restoration = undefined;
    });
    return this.restoration;
  }

  login(request: LoginRequest): Observable<AuthUser> {
    return defer(() => {
      if (this.status() === 'authenticating') {
        return throwError(() => new AuthApiError('request-in-progress'));
      }

      this.currentUser.set(null);
      this.tokens.clear();
      this.currentStatus.set('authenticating');

      return defer(() => this.api.login(request)).pipe(
        timeout(10_000),
        take(1),
        takeUntil(this.logoutRequested),
        tap({
          next: (user) => {
            this.currentUser.set(user);
            this.currentStatus.set('authenticated');
          },
          error: () => {
            this.tokens.clear();
            this.currentStatus.set('failed');
          },
        }),
        finalize(() => {
          if (this.status() === 'authenticating') {
            this.currentStatus.set('anonymous');
          }
        }),
      );
    });
  }

  logout(): void {
    this.logoutRequested.next();
    this.tokens.clear();
    this.currentUser.set(null);
    this.currentStatus.set('anonymous');
  }
}
