import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { API_BASE_URL_TOKEN } from '../../../core/config/api.config';
import { SessionTokens } from '../../../core/services/login/session-tokens.service';
import { ApiUserGateway } from './user-api.gateway';

const role = { id: 'role-id', code: 'DB_HEAD', name: 'DB Head', status: 'ACTIVE' };
const user = {
  id: 'user-id',
  name: 'API User',
  email: 'user@example.com',
  status: 'ACTIVE',
  roles: [role],
  addedById: 'creator-id',
  addedByName: 'Creator',
  clientId: 'list-client',
};

describe('Users API gateway', () => {
  let gateway: ApiUserGateway;
  let http: HttpTestingController;
  const base = 'https://api.example.com/api/v1';
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        ApiUserGateway,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL_TOKEN, useValue: 'https://api.example.com' },
        { provide: SessionTokens, useValue: { requireAccessToken: () => 'token' } },
      ],
    });
    gateway = TestBed.inject(ApiUserGateway);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  async function load() {
    const promise = gateway.load();
    const request = http.expectOne(base + '/users?page=0&size=100');
    expect(request.request.headers.get('Authorization')).toBe('Bearer token');
    request.flush({ items: [user], totalPages: 1, totalElements: 1 });
    const catalog = gateway.loadRoleOptions();
    http.expectOne(base + '/roles?page=0&size=100').flush({
      items: [role, { id: 'platform-id', code: 'PLATFORM_ADMIN', name: 'Platform Admin' }],
      totalPages: 1,
    });
    await catalog; return promise;
  }
  it('maps server IDs, account states, roles and creator identity and excludes admin creation', async () => {
    const rows = await load();
    expect(rows[0].id).toBe(user.id);
    expect(rows[0].values).toEqual(['API User', user.email, 'DB Head', '', 'Active']);
    expect(rows[0].addedBy).toBe('creator-id');
    expect(rows[0].addedByLabel).toBe('Creator');
    expect(rows[0].details['Mapped client IDs']).toEqual(['list-client']);
    expect(gateway.roleOptions()).toEqual(['DB Head']);
  });
  it('loads subsequent server pages so local search and pagination include all accounts', async () => {
    const promise = gateway.load();
    http.expectOne(base + '/users?page=0&size=100').flush({ items: [user], totalPages: 2 });
    const catalog = gateway.loadRoleOptions();
    http.expectOne(base + '/roles?page=0&size=100').flush({ items: [role], totalPages: 1 });
    await Promise.resolve();
    await Promise.resolve();
    http
      .expectOne(base + '/users?page=1&size=100')
      .flush({ items: [{ ...user, id: 'second', email: 'second@example.com' }], totalPages: 2 });
    expect(await promise).toHaveLength(2);
  });
  it('creates with backend role IDs and supported assignment fields only', async () => {
    await load();
    const promise = gateway.save(
      undefined,
      {
        Name: 'New User',
        Email: 'NEW@example.com',
        Roles: ['DB Head'],
        Mobile: 'local-only',
        City: ['Mumbai'],
      },
      { clientIds: ['client-id'], eventIds: [101] },
    );
    const request = http.expectOne(base + '/users');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      name: 'New User',
      email: 'new@example.com',
      roleIds: ['role-id'],
      clientId: 'client-id',
      eventIds: [101],
    });
    request.flush({ userId: 'new-id', status: 'PENDING', roles: [role] });
    expect((await promise).values[4]).toBe('Pending');
  });
  it('fetches fresh edit state and preserves existing PLATFORM_ADMIN in the full role replacement', async () => {
    await load();
    const promise = gateway.save('user-id', { Name: 'Updated', Roles: ['DB Head'] }, {});
    http.expectOne(base + '/users/user-id').flush({
      ...user,
      roles: [role, { id: 'platform-id', code: 'PLATFORM_ADMIN', name: 'Platform Admin' }],
      clientId: 'keep-client',
    });
    await Promise.resolve();
    await Promise.resolve();
    const request = http.expectOne(base + '/users/user-id');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      name: 'Updated',
      roleIds: ['role-id', 'platform-id'],
      clientId: 'keep-client',
    });
    request.flush(null);
    expect((await promise).details['Mapped client IDs']).toEqual(['keep-client']);
  });
  for (const assignment of [
    { clientIds: ['replacement'], expected: 'replacement' },
    { clientIds: [], expected: '' },
  ]) {
    it(`updates client assignment using clientId ${JSON.stringify(assignment.expected)}`, async () => {
      await load();
      const saving = gateway.save(
        'user-id',
        { Name: 'Updated', Roles: ['DB Head'] },
        { clientIds: assignment.clientIds },
      );
      http.expectOne(base + '/users/user-id').flush(user);
      await Promise.resolve();
      await Promise.resolve();
      const request = http.expectOne(base + '/users/user-id');
      expect(request.request.body).toEqual({
        name: 'Updated',
        roleIds: ['role-id'],
        clientId: assignment.expected,
      });
      request.flush(null);
      expect((await saving).details['Mapped client IDs']).toEqual(
        assignment.expected ? [assignment.expected] : [],
      );
    });
  }

  it('rejects multiple client assignments instead of silently dropping clients', async () => {
    await load();
    await expect(
      gateway.save(undefined, { Name: 'New', Roles: ['DB Head'] }, { clientIds: ['one', 'two'] }),
    ).rejects.toThrow('Only one client');
    http.expectNone(base + '/users');
  });

  it('sends edited event/city assignments and preserves the client on the current PUT contract', async () => {
    await load();
    const saving = gateway.save(
      'user-id',
      { Name: 'Updated', Roles: ['DB Head'] },
      { eventIds: [202, 202], cityIds: [] },
    );
    http.expectOne(base + '/users/user-id').flush({ ...user, eventIds: [101], cityIds: [1] });
    await Promise.resolve();
    await Promise.resolve();
    const request = http.expectOne(base + '/users/user-id');
    expect(request.request.body).toEqual({
      name: 'Updated',
      roleIds: ['role-id'],
      clientId: 'list-client',
      eventIds: [202],
      cityIds: [],
    });
    request.flush(null);
    const saved = await saving;
    expect(saved.details['Mapped event IDs']).toEqual([202]);
    expect(saved.details['Mapped city IDs']).toEqual([]);
  });

  it('uses the latest role-assignment name rather than overwriting it with a cached value', async () => {
    await load();
    const promise = gateway.save('user-id', { Roles: ['DB Head'] }, {});
    http.expectOne(base + '/users/user-id').flush({ ...user, name: 'New server name' });
    await Promise.resolve();
    await Promise.resolve();
    const request = http.expectOne(base + '/users/user-id');
    expect(request.request.body.name).toBe('New server name');
    request.flush(null);
    await promise;
  });
  it('rechecks account state after reactivation, which can return PENDING', async () => {
    const promise = gateway.changeStatus('user-id', 'ACTIVE');
    const request = http.expectOne(base + '/users/user-id/status');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ status: 'ACTIVE' });
    request.flush(null);
    await Promise.resolve();
    await Promise.resolve();
    http.expectOne(base + '/users/user-id').flush({ ...user, status: 'PENDING' });
    expect((await promise).values[4]).toBe('Pending');
  });
  it('does not fetch or invent a successful state when suspension is rejected', async () => {
    const promise = gateway.changeStatus('user-id', 'SUSPENDED');
    const rejected = expect(promise).rejects.toMatchObject({ status: 409 });
    http
      .expectOne(base + '/users/user-id/status')
      .flush({}, { status: 409, statusText: 'Conflict' });
    await rejected;
    http.expectNone(base + '/users/user-id');
  });
  it('rejects missing/ambiguous roles before posting a user', async () => {
    await load();
    await expect(
      gateway.save(undefined, { Name: 'Test', Email: 'test@example.com', Roles: ['Unknown'] }, {}),
    ).rejects.toThrow('cannot be identified');
    http.expectNone(base + '/users');
  });
  it('preserves every already-held role ID when multiple catalog roles share a display name', async () => {
    const duplicates = [
      { ...role, id: 'smoke-1', code: 'SMOKE_A', name: 'Smoke' },
      { ...role, id: 'smoke-2', code: 'SMOKE_B', name: 'Smoke' },
    ];
    const loading = gateway.load();
    http
      .expectOne(base + '/users?page=0&size=100')
      .flush({ items: [{ ...user, roles: duplicates }], totalPages: 1 });
    const catalog = gateway.loadRoleOptions();
    http.expectOne(base + '/roles?page=0&size=100').flush({ items: duplicates, totalPages: 1 });
    await loading;
    const saving = gateway.save('user-id', { Name: 'Updated name', Roles: ['Smoke'] }, {});
    http.expectOne(base + '/users/user-id').flush({ ...user, roles: duplicates });
    await Promise.resolve();
    await Promise.resolve();
    const request = http.expectOne(base + '/users/user-id');
    expect(request.request.body.roleIds).toEqual(['smoke-1', 'smoke-2']);
    request.flush(null);
    await saving;
  });
});
