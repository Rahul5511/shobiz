import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  convertToParamMap,
  provideRouter,
  Router,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import { AuthSession } from '../services/login/auth-session.service';
import { agHeadGuard, authGuard } from '../guards/login/login-guard';
import { AG_HEAD_ENTITIES, AG_HEAD_FLOWS, agHeadAllowed, mockAgHeadScope } from './ag-head-policy';
import { loginDestination } from '../../shared/utils/login/login-navigation';

describe('AG Head route and operation policy', () => {
  it('independently revokes each of the fourteen surfaces and eight commands', () => {
    const scope = mockAgHeadScope();
    for (const [key, feature] of Object.entries(AG_HEAD_ENTITIES)) {
      expect(agHeadAllowed(scope, key)).toBe(true);
      expect(
        agHeadAllowed({ ...scope, permissions: { ...scope.permissions, [feature]: 'N' } }, key),
      ).toBe(false);
    }
    for (const [key, feature] of Object.entries(AG_HEAD_FLOWS)) {
      expect(agHeadAllowed(scope, key, true)).toBe(true);
      expect(
        agHeadAllowed(
          { ...scope, permissions: { ...scope.permissions, [feature]: 'V' } },
          key,
          true,
        ),
      ).toBe(false);
    }
    expect(agHeadAllowed(undefined, 'Events')).toBe(false);
  });
  it('denies anonymous, other-role, missing-scope and revoked direct links while preserving allowed return URLs', () => {
    let user: any = null;
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthSession, useValue: { user: () => user, isAuthenticated: () => !!user } },
      ],
    });
    const route = (workspace: string) =>
      ({ queryParamMap: convertToParamMap({ workspace }) }) as ActivatedRouteSnapshot;
    const state = { url: '/ag-head?workspace=Assignment' } as RouterStateSnapshot;
    const guard = (workspace: string) =>
      TestBed.runInInjectionContext(() => agHeadGuard(route(workspace), state));
    const router = TestBed.inject(Router);
    const anonymous = TestBed.runInInjectionContext(() =>
      authGuard(route('Assignment'), state),
    ) as UrlTree;
    expect(router.serializeUrl(anonymous)).toContain('/login?returnUrl=');
    expect(guard('Assignment')).toBeInstanceOf(UrlTree);
    user = { roles: ['AG Manager'], agHeadScope: mockAgHeadScope() };
    expect(guard('Assignment')).toBeInstanceOf(UrlTree);
    user = { roles: ['AG Head'] };
    expect(guard('Assignment')).toBeInstanceOf(UrlTree);
    user = { roles: ['AG Head'], agHeadScope: mockAgHeadScope() };
    expect(guard('Assignment')).toBe(true);
    expect(guard('Admin')).toBeInstanceOf(UrlTree);
    user.agHeadScope.permissions['ag-manager-assignments'] = 'N';
    expect(guard('Assignment')).toBeInstanceOf(UrlTree);
    expect(router.serializeUrl(loginDestination(router, state.url))).toBe(state.url);
  });
});
