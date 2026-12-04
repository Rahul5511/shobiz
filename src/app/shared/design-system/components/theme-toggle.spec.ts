import { TestBed } from '@angular/core/testing';
import { NgageThemeToggle } from './theme-toggle';

describe('Theme toggle', () => {
  it('emits the requested theme and reflects changes from its parent', async () => {
    const fixture = TestBed.createComponent(NgageThemeToggle);
    const changes: boolean[] = [];
    fixture.componentInstance.darkChange.subscribe((value) => changes.push(value));
    await fixture.whenStable();
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    expect(button.getAttribute('role')).toBe('switch');
    expect(button.getAttribute('aria-checked')).toBe('false');
    button.click();
    expect(changes).toEqual([true]);
    fixture.componentRef.setInput('dark', true);
    await fixture.whenStable();
    expect(button.getAttribute('aria-checked')).toBe('true');
    expect(button.title).toBe('Switch to light mode');
    button.click();
    expect(changes).toEqual([true, false]);
  });

  it('ignores activation while disabled', async () => {
    const fixture = TestBed.createComponent(NgageThemeToggle);
    const changes: boolean[] = [];
    fixture.componentInstance.darkChange.subscribe((value) => changes.push(value));
    fixture.componentRef.setInput('disabled', true);
    await fixture.whenStable();
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    button.click();
    expect(button.disabled).toBe(true);
    expect(changes).toEqual([]);
  });
});
