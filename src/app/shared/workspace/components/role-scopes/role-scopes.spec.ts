import { TestBed } from '@angular/core/testing';
import { RoleScopesComponent } from './role-scopes';
import { normalizeRoleScopes, ROLE_SCOPE_MODULES } from '../../../../core/permissions/role-scopes';

describe('Role module scope controls', () => {
  it('marks only missing module scopes after validation', async () => {
    const fixture = TestBed.createComponent(RoleScopesComponent);
    fixture.componentRef.setInput('value', { ...normalizeRoleScopes({}), Events: '' });
    fixture.componentRef.setInput('showErrors', true);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const invalid = root.querySelectorAll('[aria-invalid="true"]');
    expect(invalid).toHaveLength(1);
    expect(invalid[0].id).toBe('role-scope-Events');
    expect(root.querySelector('[id="role-scope-error-Events"]')?.textContent).toContain('Events');
    fixture.destroy();
  });
  it('renders all modules, emits independent changes and keeps feature exceptions read-only', async () => {
    const fixture = TestBed.createComponent(RoleScopesComponent);
    const values = normalizeRoleScopes({});
    fixture.componentRef.setInput('value', values);
    const changed = vi.fn();
    fixture.componentInstance.changed.subscribe(changed);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const selects = root.querySelectorAll('select');
    expect(selects.length).toBe(ROLE_SCOPE_MODULES.length);
    const events = root.querySelector<HTMLSelectElement>('#role-scope-Events')!;
    expect(Array.from(events.options).map((option) => option.value)).toEqual(['', 'All', 'Assigned', 'Own']);
    events.value = 'All';
    events.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(changed).toHaveBeenCalledWith({ ...values, Events: 'All' });
    expect(values['Events']).toBe('Assigned');
    const fixed = root.querySelector('.fixed-scopes')!;
    expect(fixed.textContent).toContain('Calling work (own records)');
    expect(fixed.textContent).toContain('Own');
    expect(fixed.querySelector('select')).toBeNull();
    fixture.destroy();
  });
});
