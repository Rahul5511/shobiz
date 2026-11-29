import { TestBed } from '@angular/core/testing';
import { RecordFormComponent } from './record-form';
import { WorkspaceService } from '../../data-access/workspace.service';
import { AuthService } from '../../../../core/services/login/platform-admin-session';
import { WORKSPACE_UI_ACTIONS } from '../../models/workspace-ui-actions';

describe('Role access form', () => {
  let s: WorkspaceService;
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [RecordFormComponent],
      providers: [
        WorkspaceService,
        {
          provide: AuthService,
          useValue: {
            session: { email: 'superadmin@demo.local', roles: ['DB Head', 'Super User'] },
            users: [],
          },
        },
        { provide: WORKSPACE_UI_ACTIONS, useValue: {} },
      ],
    });
    s = TestBed.inject(WorkspaceService);
  });
  it('renders grouped PII radios and changes the selected module only', async () => {
    s.openTask('RoleBuilder');
    s.wizard.step = s.wizard.flow.steps.findIndex(
      (step: any) => step.label === 'Contact details access',
    );
    const fixture = TestBed.createComponent(RecordFormComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const groups = fixture.nativeElement.querySelectorAll('fieldset.role-access-choice');
    expect(groups.length).toBe(3);
    const labels = Array.from(groups[0].querySelectorAll('label')) as HTMLLabelElement[];
    const withPii = labels
      .find((label) => label.textContent?.trim() === 'With PII')!
      .querySelector('input')!;
    withPii.click();
    await fixture.whenStable();
    expect(s.wizard.values['Contact details access']).toEqual({
      Database: 'With PII',
      Registrations: 'No PII',
      Response: 'No PII',
    });
  });
  it('renders feature controls without the old administration checkboxes', () => {
    s.openTask('RoleBuilder');
    s.wizard.step = s.wizard.flow.steps.findIndex((step: any) => step.label === 'Permissions');
    const fixture = TestBed.createComponent(RecordFormComponent);
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelectorAll('.role-permission-editor app-permission-options')
        .length,
    ).toBe(22);
    expect(fixture.nativeElement.textContent).not.toContain('Manage user access');
    expect(fixture.nativeElement.textContent).not.toContain('Assign scoped permissions');
  });
  it('shows PII, delegation and access summary in Review and offers both warning actions', () => {
    s.openTask('RoleBuilder');
    s.setField({ label: 'Role Name' }, 'Reviewable role');
    s.toggleCanAdd('Super User', true);
    s.save();
    const fixture = TestBed.createComponent(RecordFormComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Contact details access');
    expect(fixture.nativeElement.textContent).toContain('No PII');
    expect(fixture.nativeElement.textContent).toContain('Access summary');
    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    ) as HTMLButtonElement[];
    expect(buttons.some((button) => button.textContent?.trim() === 'Review roles')).toBe(true);
    expect(buttons.some((button) => button.textContent?.trim() === 'Save anyway')).toBe(true);
  });
});
