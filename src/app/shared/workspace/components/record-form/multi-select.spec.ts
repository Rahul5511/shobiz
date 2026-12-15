import { TestBed } from '@angular/core/testing';
import { WorkspaceMultiSelect } from './multi-select';

describe('Workspace multi-select', () => {
  it('filters and selects matching options, preserves other selections, and clears them', async () => {
    const fixture = TestBed.createComponent(WorkspaceMultiSelect);
    fixture.componentRef.setInput('controlId', 'events');
    fixture.componentRef.setInput('label', 'Events');
    fixture.componentRef.setInput('options', ['Roadshow', 'Forum East', 'Forum West', 'Summit']);
    fixture.componentRef.setInput('value', ['Summit']);
    fixture.componentRef.setInput('allowSelectAll', true);
    fixture.componentInstance.changed.subscribe((values) => fixture.componentRef.setInput('value', values));
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const trigger = root.querySelector<HTMLButtonElement>('#events')!;
    trigger.click();
    await fixture.whenStable();
    expect(root.querySelector('.role-options label')?.textContent).toContain('Summit');
    const search = root.querySelector<HTMLInputElement>('input[type="search"]')!;
    search.value = 'Forum';
    search.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    const button = (text: string) => Array.from(root.querySelectorAll<HTMLButtonElement>('button'))
      .find((element) => element.textContent?.trim() === text)!;
    button('Select all matching').click();
    await fixture.whenStable();
    expect(fixture.componentInstance.value()).toEqual(['Summit', 'Forum East', 'Forum West']);
    expect(root.querySelectorAll('.role-chip')).toHaveLength(2);
    button('+1 more').click();
    await fixture.whenStable();
    expect(root.querySelectorAll('.role-chip')).toHaveLength(3);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    button('Clear selection').click();
    await fixture.whenStable();
    expect(fixture.componentInstance.value()).toEqual([]);
    expect(trigger.textContent).toContain('Select events');
    fixture.destroy();
  });

  it('exposes required-field feedback and disabled state without bulk role selection', async () => {
    const fixture = TestBed.createComponent(WorkspaceMultiSelect);
    fixture.componentRef.setInput('controlId', 'roles');
    fixture.componentRef.setInput('label', 'Roles');
    fixture.componentRef.setInput('options', ['Manager']);
    fixture.componentRef.setInput('invalid', true);
    fixture.componentRef.setInput('errorId', 'roles-error');
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const trigger = root.querySelector<HTMLButtonElement>('#roles')!;
    expect(trigger.getAttribute('aria-invalid')).toBe('true');
    expect(trigger.getAttribute('aria-describedby')).toBe('roles-error');
    expect(root.textContent).not.toContain('Select all matching');
    fixture.componentRef.setInput('disabled', true);
    await fixture.whenStable();
    expect(trigger.disabled).toBe(true);
    fixture.destroy();
  });
});
