import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NEVER } from 'rxjs';
import { AuthSession } from '../../../core/services/login/auth-session.service';
import { DEMO_CREDENTIALS } from '../../../core/services/login/login.service';
import { Login } from './login';

describe('Demo account picker', () => {
  it('fills the AG Head credentials without submitting, then signs in with the selected account', () => {
    const login = vi.fn().mockReturnValue(NEVER);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthSession, useValue: { login } }],
    });
    const fixture = TestBed.createComponent(Login);
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    expect(page.querySelectorAll('.demo-account-row')).toHaveLength(2);
    expect(page.textContent).not.toContain('Account Manager');
    const use = page.querySelector<HTMLButtonElement>('[aria-label="Use AG Head demo account"]');
    expect(use).not.toBeNull();
    use?.click();
    fixture.detectChanges();
    expect(page.querySelector<HTMLInputElement>('#email')?.value).toBe('aghead@demo.local');
    expect(page.querySelector<HTMLInputElement>('#password')?.value).toBe(
      DEMO_CREDENTIALS.password,
    );
    expect(login).not.toHaveBeenCalled();
    page
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(login).toHaveBeenCalledWith({
      email: 'aghead@demo.local',
      password: DEMO_CREDENTIALS.password,
    });
    expect(use?.disabled).toBe(true);
  });
});
