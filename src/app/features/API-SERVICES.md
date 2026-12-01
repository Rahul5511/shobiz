# API adapters prepared for later integration

These services follow the OpenAPI document in the root `postman.json`. They are
not connected to pages, guards, demo data, or the current session flow. Calling a
method returns a cold Observable: only subscribing sends the request.

| Feature | Service | Operations |
| --- | --- | --- |
| login | `LoginService` | Password login, forgot password (existing) |
| login | `AuthenticationService` | Refresh, logout, request/verify OTP, activation |
| login | `PasswordRecoveryService` | Reset password using the emailed code |
| login | `SsoService` | Sign-in navigation URL, exchange one-time code |
| account | `AccountService` | Current user, change password |
| account | `SessionsService` | List sessions, end one session, end other sessions |
| account | `PhoneVerificationService` | Request and verify a phone challenge |
| manage-access | `UsersService` | Search, get, create, update, change status |
| manage-access | `RolesService` | List, get, create, update, delete |
| manage-access | `PermissionsService` | Permission catalog |

Services live in each feature's `services/` folder, with contracts in `models/`.
`UserSearchItem` corresponds to the specification's generically named `Item`.
Response properties follow the specification's optional fields; properties
described as nullable also accept null. HTTP types do not validate JSON at runtime.

All services use the shared `API_BASE_URL_TOKEN`, whose default comes from `.env`
through `api-config.generated.ts`. `LOGIN_API_BASE_URL` aliases that same token
for compatibility. Override the shared token in providers to change the URL in
tests or a future application configuration.

Protected methods require an explicit `accessToken` argument and attach a Bearer
header only to the configured API request. There is no token storage, interceptor,
automatic refresh, error presentation, or retry behavior. Errors remain Angular
`HttpErrorResponse`; the shared `ApiError` contract describes its error body.
Each HTTP request has a 15-second timeout.

When integrating:

- Reuse a supplied device ID for the session's refresh requests. Refresh tokens
  are single-use: never automatically retry or concurrently refresh one token.
- Forgot password and OTP acceptance do not confirm that a matching account exists
  or that email/SMS was delivered. Preserve the backend's generic user messaging.
- SSO starts with full browser navigation to `SsoService.getLoginUrl()`. The
  provider calls `/api/v1/auth/sso/callback` on the backend, which redirects to
  the app. The client then exchanges the returned one-time code. The callback is
  intentionally not an HttpClient method.
- Password changes and phone verification need a recent user authentication.
  Handle the backend's reauthentication response during future UI integration.
- Backend authorization remains authoritative for users, roles, and permissions.

`src/app/api-services.spec.ts` checks the new adapters against the specification
using Angular's HTTP testing backend. No tests call a live API.
