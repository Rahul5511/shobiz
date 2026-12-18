import { TestBed } from '@angular/core/testing';
import { RecordFormComponent } from './record-form';
import { WorkspaceService } from '../../data-access/workspace.service';
import { AuthService } from '../../../../core/services/login/platform-admin-session';
import { WORKSPACE_UI_ACTIONS } from '../../models/workspace-ui-actions';
import { normalizeRoleScopes } from '../../../../core/permissions/role-scopes';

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
  it('identifies the blocking field and associates inline feedback after Next', async () => {
    s.openTask('Clients');
    const fixture = TestBed.createComponent(RecordFormComponent);
    await fixture.whenStable();
    s.next();
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    expect(s.wizard.step).toBe(0);
    const field = fixture.nativeElement.querySelector('[data-invalid-field]') as HTMLElement;
    expect(field).not.toBeNull();
    const input = field.querySelector('input')!;
    const error = field.querySelector('.field-error')!;
    expect(error.textContent).toContain(s.error);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toContain(error.id);
    const attempt = s.feedbackAttempt;
    s.next();
    expect(s.feedbackAttempt).toBe(attempt + 1);
    s.wizard.step = s.wizard.flow.steps.length - 1;
    s.save();
    expect(s.wizard.step).toBe(0);
    expect(s.invalidField).toBe(field.getAttribute('data-invalid-field'));
  });
  it('selects multiple target audiences with shared checkboxes and retains the Others field behavior', async () => {
    s.openTask('Events');
    const fixture = TestBed.createComponent(RecordFormComponent);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const group = root.querySelector('[aria-label="Target Audience options"]')!;
    const checkbox = (name: string) =>
      Array.from(group.querySelectorAll('label'))
        .find((label) => label.textContent?.trim() === name)!
        .querySelector('input')!;
    expect(group.querySelector('select')).toBeNull();
    expect(group.querySelectorAll('input:checked')).toHaveLength(0);
    checkbox('Customers').click();
    checkbox('Partners').click();
    await fixture.whenStable();
    expect(s.wizard.values['Target Audience']).toEqual(['Customers', 'Partners']);
    expect(checkbox('Customers').classList.contains('ngage-choice')).toBe(true);
    checkbox('Others').click();
    await fixture.whenStable();
    expect(root.querySelector('[id="Other Target Audience"]')).not.toBeNull();
    checkbox('Customers').click();
    checkbox('Others').click();
    await fixture.whenStable();
    expect(s.wizard.values['Target Audience']).toEqual(['Partners']);
    expect(root.querySelector('[id="Other Target Audience"]')).toBeNull();
    s.setField({ label: 'Target Audience', multi: true }, ['Prospects', 'Media']);
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    expect(checkbox('Prospects').checked).toBe(true);
    expect(checkbox('Media').checked).toBe(true);
    expect(checkbox('Partners').checked).toBe(false);
  });
  it('adds and removes client contacts with the required fields bound to the form', async () => {
    s.openTask('Clients', s.rows.Clients[0]);
    s.wizard.step = s.wizard.flow.steps.findIndex(
      (step: any) => step.label === 'Client Representatives',
    );
    const fixture = TestBed.createComponent(RecordFormComponent);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const add = Array.from(root.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Add More Contact Info',
    )!;
    add.click();
    await fixture.whenStable();
    const contact = root.querySelector('.review-contact-fields')!;
    const input = (label: string) =>
      Array.from(contact.querySelectorAll('label'))
        .find((node) => node.textContent?.trim().replace(/\s+/g, ' ').startsWith(label))!
        .querySelector('input, select') as HTMLInputElement | HTMLSelectElement;
    expect(input('Name *').required).toBe(true);
    expect(input('Phone 1 *').required).toBe(true);
    expect(input('Give Portal Access *').required).toBe(true);
    expect(input('Email').required).toBe(false);
    expect(input('Designation').required).toBe(false);
    expect(input('Phone 2').required).toBe(false);
    input('Phone 2').value = '9000000001';
    input('Phone 2').dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
    expect(s.wizard.values['Secondary contacts'][0]['Phone 2']).toBe('9000000001');
    (contact.querySelector('button') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(s.wizard.values['Secondary contacts']).toEqual([]);
    expect(root.querySelector('.review-contact-fields')).toBeNull();
  });
  it('explains roles without access and replaces the message when permissions become available', async () => {
    s.openTask('Admin');
    s.wizard.step = s.wizard.flow.steps.findIndex(
      (step: any) => step.label === 'Review',
    );
    s.setField({ label: 'Roles' }, ['DB Head']);
    const access = vi.spyOn(s, 'userAccessPreview', 'get').mockReturnValue([]);
    const fixture = TestBed.createComponent(RecordFormComponent);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('The selected roles have no access yet.');
    expect(root.textContent).toContain('This preview will update automatically');
    expect(root.querySelectorAll('app-data-table')).toHaveLength(0);
    access.mockRestore();
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    expect(root.textContent).not.toContain('The selected roles have no access yet.');
    expect(root.querySelectorAll('app-data-table')).toHaveLength(2);
    fixture.destroy();
  });
  it('searches assignment roles, retains hidden selections and clears only unlocked roles', async () => {
    s.openTask('Admin');
    s.wizard.step = s.wizard.flow.steps.findIndex((step: any) => step.label === 'Roles & Assignment');
    const fixture = TestBed.createComponent(RecordFormComponent);
    await fixture.whenStable();
    const component = fixture.componentInstance;
    const field = s.step.fields.find((item: any) => item.label === 'Roles');
    const options = s.options(field);
    expect(options.length).toBeGreaterThan(1);
    const [locked, editable] = options;
    component.openAssignment('Roles');
    component.toggleAssignment(field, locked, true);
    component.toggleAssignment(field, editable, true);
    const lockedSpy = vi.spyOn(s, 'userRoleLocked').mockImplementation((role) => role === locked);
    component.assignmentSearch = s.optionLabel(field, editable).toUpperCase();
    expect(component.filteredAssignmentOptions(field)).toContain(editable);
    component.assignmentSearch = 'no-matching-role-12345';
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const popover = root.querySelector('.assignment-popover')!;
    expect(popover.textContent).toContain('No matches found.');
    expect(popover.textContent).toContain('2 selected');
    const clear = Array.from(popover.querySelectorAll('button')).find(button => button.textContent?.trim() === 'Clear selection')!;
    clear.click();
    await fixture.whenStable();
    expect(s.wizard.values['Roles']).toEqual([locked]);
    expect(component.canClearAssignment(field)).toBe(false);
    component.openAssignment('Roles');
    component.openAssignment('Roles');
    expect(component.assignmentSearch).toBe('');
    lockedSpy.mockRestore();
    fixture.destroy();
  });
  it('keeps access preview empty until roles are selected and resets after removing them', async () => {
    s.openTask('Admin');
    const fixture = TestBed.createComponent(RecordFormComponent);
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).not.toContain('Access preview');
    s.wizard.step = s.wizard.flow.steps.findIndex((step: any) => step.label === 'Roles & Assignment');
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    expect(root.textContent).not.toContain('Access preview');
    s.wizard.step = s.wizard.flow.steps.findIndex((step: any) => step.label === 'Review');
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    const preview = () =>
      Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('h3'))
        .find((heading) => heading.textContent === 'Access preview')!
        .closest('section')!;
    expect(preview().textContent).toContain('Select a role to preview access.');
    expect(preview().querySelectorAll('app-data-table')).toHaveLength(0);
    expect(preview().textContent).not.toContain('No client, event or city assignment');
    s.setField({ label: 'Roles' }, ['DB Head', 'Super User']);
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    expect(preview().querySelectorAll('app-data-table')).toHaveLength(2);
    expect(preview().textContent).toContain('All');
    expect(preview().textContent).toContain('With PII');
    expect(preview().textContent).toContain('Platform Admin');
    expect(preview().textContent).not.toContain('Select a role to preview access.');
    s.wizard.step = s.wizard.flow.steps.findIndex(
      (step: any) => step.label === 'Review',
    );
    s.setField({ label: 'Roles' }, ['DB Head']);
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    expect(preview().textContent).not.toContain('Platform Admin');
    s.setField({ label: 'Roles' }, []);
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    expect(preview().textContent).toContain('Select a role to preview access.');
    expect(preview().querySelectorAll('app-data-table')).toHaveLength(0);
    expect(preview().querySelectorAll('.chip')).toHaveLength(0);
    fixture.destroy();
  });
  it('renders grouped PII radios and changes the selected module only', async () => {
    s.openTask('RoleBuilder');
    s.wizard.step = s.wizard.flow.steps.findIndex((step: any) => step.label === 'Permissions');
    const fixture = TestBed.createComponent(RecordFormComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const groups = fixture.nativeElement.querySelectorAll('fieldset.inline-pii');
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
    for (const group of s.roleFeatureGroups) s.roleModuleExpanded[group.module] = true;
    const fixture = TestBed.createComponent(RecordFormComponent);
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelectorAll('.role-permission-editor app-permission-options')
        .length,
    ).toBe(22);
    expect(fixture.nativeElement.textContent).not.toContain('Manage user access');
    expect(fixture.nativeElement.textContent).not.toContain('Assign scoped permissions');
  });
  it('propagates module access, derives Custom from child changes and preserves PII', () => {
    s.openTask('RoleBuilder');
    const group = s.roleFeatureGroups.find((group) => group.module === 'Database')!;
    s.setRoleModule(group, 'V');
    expect(s.roleModuleExpanded['Database']).toBe(true);
    expect(
      group.features.every((feature) => s.wizard.values['Feature permissions'][feature.id] === 'V'),
    ).toBe(true);
    expect(s.roleModuleLevel(group)).toBe('V');
    s.setRoleFeature(group.features[0].id, 'M');
    expect(s.roleModuleLevel(group)).toBe('Custom');
    s.setPii('Database', 'With PII');
    s.setRoleModule(group, 'N');
    expect(s.roleModuleLevel(group)).toBe('N');
    expect(s.wizard.values['Contact details access'].Database).toBe('With PII');
    expect(s.wizard.flow.steps.some((step: any) => step.label === 'Contact details access')).toBe(
      false,
    );
    expect(
      s.wizard.flow.steps
        .find((step: any) => step.label === 'Permissions')
        .fields.some((field: any) => field.kind === 'modulescopes'),
    ).toBe(true);
  });
  it('expands modules from their names without changing permissions and resets expansion for the next role', () => {
    s.openTask('RoleBuilder');
    s.wizard.step = s.wizard.flow.steps.findIndex((step: any) => step.label === 'Permissions');
    const fixture = TestBed.createComponent(RecordFormComponent);
    fixture.detectChanges();
    const module = fixture.nativeElement.querySelector('.role-permission-module') as HTMLElement;
    expect(module.querySelector('.role-feature-row')).toBeNull();
    (module.querySelector('.role-module-title') as HTMLElement).click();
    fixture.detectChanges();
    expect(module.querySelector('.role-feature-row')).not.toBeNull();
    expect(module.textContent).toContain('No access to this feature.');
    (module.querySelector('.module-permission-options button:nth-child(3)') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(module.querySelector('.role-feature-row')).not.toBeNull();
    expect(module.textContent).toContain('Create and edit clients, add and remove client contacts');
    s.openTask('RoleBuilder');
    expect(Object.keys(s.roleModuleExpanded)).toHaveLength(0);
  });
  it('maps an older Can add draft to Permissions while preserving selections', () => {
    s.openTask('RoleBuilder');
    s.toggleCanAdd('Super User', true);
    const draft = JSON.parse(JSON.stringify(s.wizard));
    draft.flow.steps.splice(2, 0, { label: 'Can add', fields: [] });
    draft.step = 2;
    draft.visited = 2;
    s.drafts[s.draftKey()] = draft;
    s.openTask('RoleBuilder');
    expect(s.step.label).toBe('Permissions');
    expect(s.wizard.visited).toBe(1);
    expect(s.wizard.values['Can add']).toEqual(['Super User']);
  });
  it('keeps the summary in Review and supports searching, selecting and removing delegated roles', async () => {
    s.openTask('RoleBuilder');
    expect(s.wizard.flow.steps.map((step: any) => step.label)).toEqual(['Role Details', 'Permissions', 'Review']);
    const fixture = TestBed.createComponent(RecordFormComponent);
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).not.toContain('Access summary');
    s.wizard.step = 1;
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).not.toContain('Access summary');
    expect(fixture.nativeElement.querySelectorAll('.module-scope select').length).toBe(s.roleFeatureGroups.length);
    fixture.componentInstance.canAddSearch = 'platform';
    expect(fixture.componentInstance.filteredCanAddRoles()).toContain('Super User');
    s.toggleCanAdd('Super User', true);
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('#can-add-trigger').textContent).toContain('1 roles selected');
    fixture.nativeElement.querySelector('.can-add-chip button').click();
    expect(s.wizard.values['Can add']).toEqual([]);
    s.wizard.step = 2;
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Access summary');
    fixture.componentInstance.reviewCanAdd();
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    await fixture.whenStable();
    expect(s.wizard.step).toBe(1);
    expect(document.activeElement).toBe(fixture.nativeElement.querySelector('#can-add-trigger'));
  });
  it('reveals assignment fields in order and clears dependent selections', () => {
    s.openTask('Admin');
    expect(s.fieldVisible({ label: 'Client' })).toBe(false);
    s.setField({ label: 'Roles' }, ['DB Head']);
    expect(s.fieldVisible({ label: 'Client' })).toBe(true);
    expect(s.fieldVisible({ label: 'Event' })).toBe(false);
    s.setField({ label: 'Client' }, 'Northstar Technologies');
    expect(s.fieldVisible({ label: 'Event' })).toBe(true);
    expect(s.fieldVisible({ label: 'City' })).toBe(false);
    s.setField({ label: 'Event' }, ['Northstar Roadshow']);
    expect(s.fieldVisible({ label: 'City' })).toBe(true);
    s.setField({ label: 'City' }, ['Mumbai']);
    s.setField({ label: 'Client' }, 'CloudWorks');
    expect([s.wizard.values.Event].flat().filter(Boolean)).toEqual([]);
    expect(s.wizard.values.City).toEqual([]);
    expect(
      s.fields(s.wizard.flow).some((field: any) => ['Country', 'State'].includes(field.label)),
    ).toBe(false);
  });
  it('shows PII, delegation and access summary in Review and offers both warning actions', () => {
    s.openTask('RoleBuilder');
    s.setField({ label: 'Role Name' }, 'Reviewable role');
    s.setField({ label: 'Module scopes' }, normalizeRoleScopes({}));
    s.toggleCanAdd('Super User', true);
    s.save();
    s.wizard.step = s.wizard.flow.steps.length - 1;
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
  it('opens subsequent role steps at the top and focuses their heading', async () => {
    const original = HTMLElement.prototype.scrollIntoView;
    const scroll = vi.fn();
    HTMLElement.prototype.scrollIntoView = scroll;
    try {
      s.openTask('RoleBuilder');
      s.wizard.values['Role Name'] = 'Scroll test role';
      s.wizard.values['Module scopes'] = normalizeRoleScopes({});
      s.wizard.step = s.wizard.flow.steps.findIndex(
        (step: { label: string }) => step.label === 'Permissions',
      );
      s.wizard.visited = s.wizard.flow.steps.length - 1;
      const fixture = TestBed.createComponent(RecordFormComponent);
      fixture.detectChanges();
      await fixture.whenStable();
      const root = fixture.nativeElement as HTMLElement;
      for (const label of ['Review']) {
        scroll.mockClear();
        const next = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find((button) =>
          button.textContent?.trim().startsWith('Next'),
        )!;
        next.click();
        await fixture.whenStable();
        expect(s.step.label).toBe(label);
        expect(scroll).toHaveBeenCalledWith({ block: 'start', behavior: 'instant' });
        expect(document.activeElement).toBe(root.querySelector('[data-step-heading]'));
      }
      fixture.destroy();
    } finally {
      HTMLElement.prototype.scrollIntoView = original;
    }
  });

  it('clears all assignable roles while preserving the search filter', async () => {
    s.openTask('RoleBuilder');
    s.wizard.step = 1;
    s.toggleCanAdd('Super User', true);
    const fixture = TestBed.createComponent(RecordFormComponent);
    fixture.componentInstance.canAddSearch = 'platform';
    fixture.detectChanges();
    const clear = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find((button) => button.textContent?.trim() === 'Clear selection')!;
    expect(clear.disabled).toBe(false);
    clear.click();
    await fixture.whenStable();
    expect(s.wizard.values['Can add']).toEqual([]);
    expect(fixture.componentInstance.canAddSearch).toBe('platform');
    expect(clear.disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('.can-add-footer [role="status"]').textContent).toContain('0 selected');
    fixture.destroy();
  });

  it('disables both save actions with the same saving state', async () => {
    s.openTask('RoleBuilder');
    s.wizard.step = s.wizard.flow.steps.length - 1;
    s.wizard.canAddWarningPending = true;
    vi.spyOn(s, 'canAddWarning', 'get').mockReturnValue(['Account Manager']);
    const fixture = TestBed.createComponent(RecordFormComponent);
    fixture.detectChanges();
    s.roleSaving.set(true);
    await fixture.whenStable();
    const saveButtons = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).filter((button) => button.textContent?.trim() === 'Saving...');
    expect(saveButtons).toHaveLength(2);
    expect(saveButtons.every((button) => button.disabled)).toBe(true);
    expect(saveButtons.every((button) => button.getAttribute('aria-busy') === 'true')).toBe(true);
    s.roleSaving.set(false);
    await fixture.whenStable();
    expect(saveButtons.every((button) => !button.disabled)).toBe(true);
    fixture.destroy();
    vi.restoreAllMocks();
  });
});
