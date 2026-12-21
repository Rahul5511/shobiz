import { firstValueFrom } from 'rxjs';
import { AuthApiError } from '../../models/login/login.models';
import { DEMO_CREDENTIALS, LoginService } from './login.service';

describe('LoginService dummy login', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('simulates latency and returns a user without credentials', async () => {
    const result = firstValueFrom(new LoginService().login(DEMO_CREDENTIALS));
    let resolved = false;
    void result.then(() => (resolved = true));
    await vi.advanceTimersByTimeAsync(649);
    expect(resolved).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await result).toEqual({
      id: DEMO_CREDENTIALS.email,
      name: 'Platform Admin',
      role: 'Super User',
      roles: ['Super User'],
      email: DEMO_CREDENTIALS.email,
    });
  });

  it('normalizes email but treats the password as case sensitive', async () => {
    const api = new LoginService();
    const result = firstValueFrom(
      api.login({ ...DEMO_CREDENTIALS, email: ' SUPERADMIN@DEMO.LOCAL ' }),
    );
    await vi.advanceTimersByTimeAsync(650);
    expect((await result).email).toBe(DEMO_CREDENTIALS.email);

    const invalid = expect(
      firstValueFrom(api.login({ ...DEMO_CREDENTIALS, password: 'demo@123' })),
    ).rejects.toEqual(new AuthApiError('invalid-credentials'));
    await vi.advanceTimersByTimeAsync(650);
    await invalid;
  });

  it('rejects an unknown account', async () => {
    const invalid = expect(
      firstValueFrom(new LoginService().login({ ...DEMO_CREDENTIALS, email: 'other@example.com' })),
    ).rejects.toEqual(new AuthApiError('invalid-credentials'));
    await vi.advanceTimersByTimeAsync(650);
    await invalid;
  });

  it('does not restore or authenticate accounts for roles that are not currently enabled', async () => {
    localStorage.clear();
    localStorage.setItem(
      'ngage-demo-users',
      JSON.stringify([
        {
          email: 'accountmanager@demo.local',
          name: 'Account Manager',
          roles: ['Account Manager'],
          method: 'Email & Password',
        },
      ]),
    );
    const api = new LoginService();
    expect(api.users.map((user) => user.email)).toEqual([
      'superadmin@demo.local',
      'aghead@demo.local',
    ]);
    api.upsertDemoUser(
      'accountmanager@demo.local',
      'Account Manager',
      ['Account Manager'],
      'Email & Password',
    );
    const rejected = expect(
      firstValueFrom(
        api.login({ email: 'accountmanager@demo.local', password: DEMO_CREDENTIALS.password }),
      ),
    ).rejects.toEqual(new AuthApiError('invalid-credentials'));
    await vi.advanceTimersByTimeAsync(650);
    await rejected;
    localStorage.clear();
  });

  it('keeps disabled built-in users disabled when another account is updated and after reload', async () => {
    localStorage.clear();
    const api = new LoginService();
    api.upsertDemoUser('aghead@demo.local', 'AG Head', ['AG Head'], 'Email & Password', 'Disabled');
    api.upsertDemoUser(
      'superadmin@demo.local',
      'Platform Admin',
      ['Super User'],
      'Email & Password',
    );
    const restored = new LoginService();
    expect(restored.users.find((user) => user.email === 'aghead@demo.local')?.status).toBe(
      'Disabled',
    );
    const rejected = expect(
      firstValueFrom(restored.login({ email: 'aghead@demo.local', password: 'Demo@123' })),
    ).rejects.toEqual(new AuthApiError('invalid-credentials'));
    await vi.advanceTimersByTimeAsync(650);
    await rejected;
    restored.setUserStatus('aghead@demo.local', 'Active');
    const accepted = firstValueFrom(
      restored.login({ email: 'aghead@demo.local', password: 'Demo@123' }),
    );
    await vi.advanceTimersByTimeAsync(650);
    expect((await accepted).role).toBe('AG Head');
    localStorage.clear();
  });

  it('keeps all assigned roles without an active multi-role selection and changes the demo password only in this service session', async () => {
    localStorage.clear();
    const api = new LoginService();
    api.upsertDemoUser(
      'new@demo.local',
      'New User',
      ['Account Manager', 'Super User'],
      'Email & Password',
    );
    const result = firstValueFrom(api.login({ email: 'new@demo.local', password: 'Demo@123' }));
    await vi.advanceTimersByTimeAsync(650);
    const user = await result;
    expect(user.role).toBeUndefined();
    expect(user.roles).toEqual(['Account Manager', 'Super User']);
    expect(api.changePassword('new@demo.local', 'wrong', 'Changed@123', 'Changed@123')).toContain(
      'incorrect',
    );
    expect(api.changePassword('new@demo.local', 'Demo@123', 'short', 'short')).toContain(
      '8 characters',
    );
    expect(api.changePassword('new@demo.local', 'Demo@123', 'Changed@123', 'different')).toContain(
      'match',
    );
    expect(api.changePassword('new@demo.local', 'Demo@123', 'Changed@123', 'Changed@123')).toBe('');
    const changed = firstValueFrom(api.login({ email: 'new@demo.local', password: 'Changed@123' }));
    await vi.advanceTimersByTimeAsync(650);
    expect((await changed).email).toBe('new@demo.local');
    const restored = firstValueFrom(
      new LoginService().login({ email: 'new@demo.local', password: 'Demo@123' }),
    );
    await vi.advanceTimersByTimeAsync(650);
    expect((await restored).email).toBe('new@demo.local');
    localStorage.clear();
  });
});
