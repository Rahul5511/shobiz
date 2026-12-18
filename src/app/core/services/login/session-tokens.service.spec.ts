import { SessionTokens } from './session-tokens.service';

describe('SessionTokens', () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
  });

  it('restores the saved access token in a new service instance', () => {
    new SessionTokens().set('access');
    expect(sessionStorage.getItem('ngage-access-token')).toBe('access');
    expect(new SessionTokens().requireAccessToken()).toBe('access');
  });

  it('restores the rotated refresh token and clears both tokens on logout', () => {
    const tokens = new SessionTokens();
    tokens.set('access', 'refresh');
    tokens.set('new-access', 'new-refresh', true);
    expect(new SessionTokens().refreshToken()).toBe('new-refresh');
    tokens.clear();
    expect(new SessionTokens().refreshToken()).toBeNull();
    expect(new SessionTokens().accessToken()).toBeNull();
  });

  it('removes only the access token on logout', () => {
    sessionStorage.setItem('unrelated', 'keep');
    const tokens = new SessionTokens();
    tokens.set('access');
    tokens.clear();
    expect(tokens.accessToken()).toBeNull();
    expect(new SessionTokens().accessToken()).toBeNull();
    expect(sessionStorage.getItem('unrelated')).toBe('keep');
    expect(() => tokens.requireAccessToken()).toThrow('Your session has ended.');
  });

  it('supports the active session when browser storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('Blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Blocked');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('Blocked');
    });
    const tokens = new SessionTokens();
    expect(tokens.accessToken()).toBeNull();
    tokens.set('access');
    expect(tokens.requireAccessToken()).toBe('access');
    tokens.clear();
    expect(tokens.accessToken()).toBeNull();
  });
});
