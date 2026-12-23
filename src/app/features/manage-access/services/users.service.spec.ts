import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { UsersService } from './users.service';
import { CreateUserRequest, UpdateUserRequest } from '../models/access-api.models';

describe('UsersService single role validation', () => {
  beforeEach(() => TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  }));

  for (const roleIds of [[], ['one', 'two'], [''], ['   ']]) {
    it(`rejects create and update with invalid roles ${JSON.stringify(roleIds)}`, () => {
      const service = TestBed.inject(UsersService);
      const error = vi.fn();
      service.create({ email: 'user@example.com', name: 'User', roleIds } as unknown as CreateUserRequest, 'token')
        .subscribe({ error });
      service.update('user', { name: 'User', roleIds } as unknown as UpdateUserRequest, 'token')
        .subscribe({ error });
      expect(error).toHaveBeenCalledTimes(2);
      expect(error.mock.calls[0][0].message).toBe('Select exactly one role.');
      TestBed.inject(HttpTestingController).expectNone(() => true);
    });
  }
});
