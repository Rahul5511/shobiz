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
  it('saves a parent role, restores it on edit and allows clearing it to None', async () => {
    s.openTask('RoleBuilder');
    s.setField({ label: 'Role Name' }, 'Portfolio Coordinator');
    s.setField({ label: 'Module scopes' }, normalizeRoleScopes({}));
    const fixture = TestBed.createComponent(RecordFormComponent);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const select = root.querySelector<HTMLSelectElement>('select[id="Parent role"]')!;
    expect(select).not.toBeNull();
    expect(select.options[0].textContent?.trim()).toBe('None');
    expect(select.value).toBe('');
    expect(Array.from(select.options).some((option) => option.value === 'DB Head')).toBe(true);
    const fields = s.wizard.flow.steps[0].fields.map((field: any) => field.label);
    expect(fields.slice(0, 2)).toEqual(['Role Name', 'Parent role']);
    select.value = 'DB Head';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await fixture.whenStable();
    expect(s.wizard.values['Parent role']).toBe('DB Head');
    s.wizard.step = s.wizard.flow.steps.length - 1;
    s.save();
    expect(s.error).toBe('');
    const saved = s.rows.RoleBuilder.find((row: any) => row.values[0] === 'Portfolio Coordinator');
    expect(saved?.details['Parent role']).toBe('DB Head');
    s.openTask('RoleBuilder', saved);
    fixture.changeDetectorRef.detectChanges();
    await fixture.whenStable();
    const editSelect = root.querySelector<HTMLSelectElement>('select[id="Parent role"]')!;
    expect(editSelect.value).toBe('DB Head');
    expect(Array.from(editSelect.options).some((option) => option.value === 'Portfolio Coordinator')).toBe(false);
    editSelect.value = '';
    editSelect.dispatchEvent(new Event('change', { bubbles: true }));
    await fixture.whenStable();
    s.wizard.step = s.wizard.flow.steps.length - 1;
    s.save();
    expect(saved.details['Parent role']).toBe('');
    fixture.destroy();
  });
  it('previews, replaces and removes client logos without adding a banner field', async () => {
    s.openTask('Clients', s.rows.Clients[0]);
    s.wizard.step = s.wizard.flow.steps.findIndex((step: any) => step.label === 'Branding & Address');
    s.wizard.values['Client logo'] = '';
    s.wizard.values['Client logo preview'] = '';
    const actions = TestBed.inject(WORKSPACE_UI_ACTIONS);
    let pendingUpload: Promise<void>;
    actions.upload = (field, event) => pendingUpload = s.file(field, event);
    const fixture = TestBed.createComponent(RecordFormComponent);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('app-client-logo img')).toBeNull();
    expect(root.textContent).toContain('No logo uploaded');
    expect(root.querySelector('[id="Client banner"]')).toBeNull();
    const upload = async (name: string) => {
      const input = root.querySelector<HTMLInputElement>('app-client-logo input')!;
      Object.defineProperty(input, 'files', { configurable: true, value: [new File(['logo'], name, { type: 'image/png' })] });
      input.dispatchEvent(new Event('change', { bubbles: true }));
      await pendingUpload!;
      await fixture.whenStable();
    };
    await upload('client.png');
    expect(s.wizard.values['Client logo']).toBe('client.png');
    expect(root.querySelector('app-client-logo img')?.getAttribute('src')).toContain('data:image/png');
    expect(root.textContent).toContain('Replace logo');
    await upload('replacement.png');
    expect(s.wizard.values['Client logo']).toBe('replacement.png');
    Array.from(root.querySelectorAll<HTMLButtonElement>('app-client-logo button')).find(button => button.textContent?.trim() === 'Remove logo')!.click();
    await fixture.whenStable();
    expect(s.wizard.values['Client logo preview']).toBe('');
    expect(s.wizard.values['Client logo']).toBe('');
    expect(root.querySelector('app-client-logo img')).toBeNull();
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
  it('edits scopes inline without changing other access settings and reveals missing scopes', async () => {
    s.openTask('RoleBuilder');
    s.wizard.step = s.wizard.flow.steps.findIndex((step: any) =>
      step.fields.some((field: any) => field.kind === 'permissions'),
    );
    s.setField({ label: 'Module scopes' }, normalizeRoleScopes({}));
    const fixture = TestBed.createComponent(RecordFormComponent);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('app-role-scopes')).toBeNull();
    expect(root.querySelectorAll('.inline-module-scope select')).toHaveLength(s.roleFeatureGroups.length);
    const permissions = { ...s.wizard.values['Feature permissions'] };
    const pii = { ...s.wizard.values['Contact details access'] };
    const scopes = { ...s.wizard.values['Module scopes'] };
    const events = root.querySelector<HTMLSelectElement>('#role-scope-Events')!;
    expect(events.closest('.role-module-header')?.querySelector('.module-permission-options')).not.toBeNull();
    events.value = 'All';
    events.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(s.wizard.values['Module scopes']).toEqual({ ...scopes, Events: 'All' });
    expect(s.wizard.values['Feature permissions']).toEqual(permissions);
    expect(s.wizard.values['Contact details access']).toEqual(pii);
    s.setField({ label: 'Module scopes' }, { ...scopes, Events: '' });
    s.next();
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    expect(s.invalidField).toBe('Module scopes');
    expect(root.querySelectorAll('.inline-module-scope [aria-invalid="true"]')).toHaveLength(1);
    expect(events.getAttribute('aria-describedby')).toBe('role-scope-error-Events');
    expect(root.querySelector('[data-invalid-field="Module scopes"]')?.contains(events)).toBe(true);
    fixture.destroy();
  });
  it('selects multiple target audiences in the dropdown and retains the Others field behavior', async () => {
    s.openTask('Events');
    const fixture = TestBed.createComponent(RecordFormComponent);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const trigger = root.querySelector<HTMLButtonElement>('[id="Target Audience"]')!;
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    trigger.click();
    await fixture.whenStable();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const group = root.querySelector('app-workspace-multi-select')!;
    const checkbox = (name: string) =>
      Array.from(group.querySelectorAll('label'))
        .find((label) => label.textContent?.trim() === name)!
        .querySelector('input')!;
    expect(group.querySelector('select')).toBeNull();
    expect(group.querySelectorAll('input:checked')).toHaveLength(0);
    checkbox('Customers').click();
    await fixture.whenStable();
    checkbox('Partners').click();
    await fixture.whenStable();
    expect(s.wizard.values['Target Audience']).toEqual(['Customers', 'Partners']);
    expect(checkbox('Customers').classList.contains('ngage-choice')).toBe(true);
    checkbox('Others').click();
    await fixture.whenStable();
    expect(root.querySelector('[id="Other Target Audience"]')).not.toBeNull();
    checkbox('Customers').click();
    await fixture.whenStable();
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
  it('shows the brief attachment in create and edit forms and removes the selected file', async () => {
    for (const row of [undefined, s.rows.Events[0]]) {
      s.openTask('Events', row);
      s.setField({ label: 'Event attachment' }, 'event-brief.pdf');
      const fixture = TestBed.createComponent(RecordFormComponent);
      await fixture.whenStable();
      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelector('[id="Event Brief"]')).not.toBeNull();
      const attachment = root.querySelector('.event-attachment-field')!;
      expect(attachment.querySelector('input[type="file"]')).not.toBeNull();
      expect(attachment.textContent).toContain('event-brief.pdf');
      attachment.querySelector<HTMLButtonElement>('button')!.click();
      await fixture.whenStable();
      expect(s.wizard.values['Event attachment']).toBe('');
      expect(attachment.textContent).toContain('No file attached');
      fixture.destroy();
    }
  });
  it('saves secondary contact cards and cancels draft changes', async () => {
    s.openTask('Clients', s.rows.Clients[0]);
    s.wizard.step = s.wizard.flow.steps.findIndex((step: any) => step.label === 'Client Representatives');
    s.wizard.values['Secondary contacts'] = [];
    const fixture = TestBed.createComponent(RecordFormComponent);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const click = async (text: string) => {
      Array.from(root.querySelectorAll<HTMLButtonElement>('app-secondary-contacts button')).find(button => (button.getAttribute('aria-label') || button.textContent?.trim()) === text)!.click();
      await fixture.whenStable();
    };
    await click('Add Contact');
    expect(s.wizard.values['Secondary contacts']).toEqual([]);
    const controls = root.querySelectorAll<HTMLInputElement>('app-secondary-contacts input');
    for (const [i, value] of ['Sanjay', 'sanjay@example.com', 'SE', '98349839483', '9000000001'].entries()) {
      controls[i].value = value;
      controls[i].dispatchEvent(new Event('input', { bubbles: true }));
    }
    const select = root.querySelector<HTMLSelectElement>('app-secondary-contacts select')!;
    select.value = 'No';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await fixture.whenStable();
    await click('Save');
    expect(s.wizard.values['Secondary contacts'][0]['Name']).toBe('Sanjay');
    expect(root.querySelector('app-secondary-contacts article')?.textContent).toContain('sanjay@example.com');
    await click('Edit Sanjay');
    const name = root.querySelector<HTMLInputElement>('app-secondary-contacts input')!;
    name.value = 'Unsaved';
    name.dispatchEvent(new Event('input', { bubbles: true }));
    await click('Cancel');
    expect(s.wizard.values['Secondary contacts'][0]['Name']).toBe('Sanjay');
    await click('Add Contact');
    await click('Cancel');
    expect(s.wizard.values['Secondary contacts']).toHaveLength(1);
    await click('Remove Sanjay');
    expect(s.wizard.values['Secondary contacts']).toEqual([]);
  });
  it('omits access preview from create and edit user forms while retaining role assignment', async () => {
    for (const row of [null, s.rows.Admin[0]]) {
      s.openTask('Admin', row);
      const fixture = TestBed.createComponent(RecordFormComponent);
      s.wizard.step = s.wizard.flow.steps.findIndex(
        (step: any) => step.label === 'Identity',
      );
      s.setField({ label: 'Roles' }, ['DB Head']);
      await fixture.whenStable();
      const root = fixture.nativeElement as HTMLElement;
      expect(root.textContent).not.toContain('Access preview');
      expect(root.textContent).not.toContain('Access combines all selected roles');
      expect(root.textContent).toContain('Roles');
      expect(root.querySelector('select[id="Roles"]')).not.toBeNull();
      expect(root.querySelector('[id="Client"]')).toBeNull();
      expect(root.querySelector('label[for="Client"]')).toBeNull();
      expect(root.querySelectorAll('app-data-table')).toHaveLength(0);
      fixture.destroy();
    }
  });
  it('preselects the saved role and replaces the selection through the native dropdown', async () => {
    const row = s.rows.Admin.find((row: any) => row.details.Roles?.length === 1)!;
    s.openTask('Admin', row);
    s.wizard.step = s.wizard.flow.steps.findIndex((step: any) => step.label === 'Identity');
    const fixture = TestBed.createComponent(RecordFormComponent);
    await fixture.whenStable();
    const select = fixture.nativeElement.querySelector('select[id="Roles"]') as HTMLSelectElement;
    expect(select.multiple).toBe(false);
    expect(select.required).toBe(true);
    expect(select.selectedOptions[0].textContent?.trim()).toBe(s.labelRole(row.details.Roles[0]));
    const next = Array.from(select.options).find(option => option.textContent?.trim() === s.labelRole('DB Head'))!;
    select.value = next.value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await fixture.whenStable();
    expect(s.wizard.values.Roles).toBe('DB Head');
    expect(select.selectedOptions).toHaveLength(1);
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
  it('shows the selected access message directly for module and custom feature permissions', async () => {
    s.openTask('RoleBuilder');
    s.wizard.step = s.wizard.flow.steps.findIndex((step: any) => step.label === 'Permissions');
    const group = s.roleFeatureGroups.find((group) => group.module === 'Events')!;
    const fixture = TestBed.createComponent(RecordFormComponent);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const module = () => Array.from(root.querySelectorAll('.role-permission-module'))
      .find((element) => element.querySelector('.role-module-title')?.textContent?.trim() === 'Events')!;
    const choose = async (level: string) => {
      const button = Array.from(module().querySelectorAll<HTMLButtonElement>('.module-permission-options button'))
        .find((button) => button.textContent?.trim() === level)!;
      button.click();
      await fixture.whenStable();
    };
    const descriptions = () => Array.from(module().querySelectorAll('.role-feature-row > div > p'))
      .map((element) => element.textContent?.trim());
    await choose('View');
    expect(descriptions()).toEqual(group.features.map((feature) => feature.description));
    await choose('Manage');
    expect(descriptions()).toEqual(group.features.map((feature) => feature.manageDescription));
    s.setRoleFeature(group.features[0].id, 'V');
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    expect(s.roleModuleLevel(group)).toBe('Custom');
    expect(descriptions()).toEqual([group.features[0].description, group.features[1].manageDescription]);
    await choose('None');
    expect(descriptions()).toEqual(group.features.map(() => 'No access to this feature.'));
    expect(module().querySelector('details')).toBeNull();
    expect(module().textContent).not.toContain('Manage access details');
    fixture.destroy();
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
  it('toggles modules without changing access and resets expansion for the next role', () => {
    s.openTask('RoleBuilder');
    s.wizard.step = s.wizard.flow.steps.findIndex((step: any) => step.label === 'Permissions');
    const fixture = TestBed.createComponent(RecordFormComponent);
    fixture.detectChanges();
    const module = fixture.nativeElement.querySelector('.role-permission-module') as HTMLElement;
    expect(module.querySelector('.role-feature-row')).toBeNull();
    const permissions = { ...s.wizard.values['Feature permissions'] };
    (module.querySelector('.role-module-title') as HTMLElement).click();
    fixture.detectChanges();
    expect(module.querySelector('.role-feature-row')).not.toBeNull();
    expect(module.querySelector('.role-module-identity')?.getAttribute('aria-expanded')).toBe('true');
    expect(s.wizard.values['Feature permissions']).toEqual(permissions);
    (module.querySelector('.role-module-identity') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(module.querySelector('.role-feature-row')).toBeNull();
    (module.querySelector('.module-permission-options button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(module.querySelector('.role-feature-row')).not.toBeNull();
    expect(module.textContent).toContain('No access to this feature.');
    s.openTask('RoleBuilder');
    expect(Object.keys(s.roleModuleExpanded)).toHaveLength(0);
  });
  it('shows name, email and roles in Identity for create and edit without an assignment tab', async () => {
    for (const row of [null, s.rows.Admin[0]]) {
      s.openTask('Admin', row);
      s.wizard.step = s.wizard.flow.steps.findIndex((step: any) => step.label === 'Identity');
      const fixture = TestBed.createComponent(RecordFormComponent);
      await fixture.whenStable();
      const root = fixture.nativeElement as HTMLElement;
      expect(s.wizard.flow.steps.map((step: any) => step.label)).toEqual(['Identity', 'Review']);
      expect(root.querySelector('input[id="Name"]')).not.toBeNull();
      expect(root.querySelector('input[id="Email"]')).not.toBeNull();
      expect(root.querySelector('nav.steps')?.textContent).not.toContain('Roles & Assignment');
      for (const role of ['DB Head', 'Event Executive', 'Super User']) {
        s.setField({ label: 'Roles' }, role);
        fixture.changeDetectorRef.markForCheck();
        await fixture.whenStable();
        expect(root.querySelector('select[id="Roles"]')).not.toBeNull();
        for (const field of ['Client', 'Event', 'City']) {
          expect(root.querySelector(`[id="${field}"]`)).toBeNull();
          expect(root.querySelector(`label[for="${field}"]`)).toBeNull();
        }
        expect(root.querySelector('app-workspace-multi-select')).toBeNull();
      }
      fixture.destroy();
    }
  });
  it('shows PII, delegation and access summary in Review and offers both warning actions', () => {
    s.openTask('RoleBuilder');
    s.setField({ label: 'Role Name' }, 'Reviewable role');
    s.setField({ label: 'Module scopes' }, normalizeRoleScopes({}));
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
  it('removes selected roles through chip buttons without opening the dropdown', async () => {
    s.openTask('RoleBuilder');
    s.reviewCanAdd();
    const roles = s.allRoleOptions().slice(0, 2);
    roles.forEach((role) => s.toggleCanAdd(role, true));
    const fixture = TestBed.createComponent(RecordFormComponent);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const trigger = root.querySelector<HTMLButtonElement>('[id="Can add"]')!;
    const remove = () => root.querySelector<HTMLButtonElement>('.remove-role')!;
    expect(remove().getAttribute('aria-label')).toBe('Remove ' + s.labelRole(roles[0]));
    remove().click();
    await fixture.whenStable();
    expect(s.wizard.values['Can add']).toEqual([roles[1]]);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
    remove().click();
    await fixture.whenStable();
    expect(s.wizard.values['Can add']).toEqual([]);
    expect(root.querySelector('.selected-roles')).toBeNull();
    expect(trigger.textContent).toContain('Select roles');
    fixture.destroy();
  });
  it('selects and searches multiple Can add roles in Permissions and returns there from warnings', async () => {
    s.openTask('RoleBuilder');
    expect(s.wizard.flow.steps.some((step: any) => step.label === 'Can add')).toBe(false);
    s.reviewCanAdd();
    const fixture = TestBed.createComponent(RecordFormComponent);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const trigger = root.querySelector<HTMLButtonElement>('[id="Can add"]')!;
    expect(trigger.textContent).toContain('Select roles');
    trigger.click();
    await fixture.whenStable();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const options = Array.from(root.querySelectorAll<HTMLInputElement>('app-can-add-select input[type="checkbox"]'));
    const roles = s.allRoleOptions();
    options[0].click();
    await fixture.whenStable();
    options[1].click();
    await fixture.whenStable();
    expect(s.wizard.values['Can add']).toEqual(roles.slice(0, 2));
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(root.querySelector('.selected-roles')?.textContent).toContain(s.labelRole(roles[0]));
    const search = root.querySelector<HTMLInputElement>('#can-add-search')!;
    search.value = 'no-role-matches-this';
    search.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(root.textContent).toContain('No matching options.');
    expect(s.wizard.values['Can add']).toEqual(roles.slice(0, 2));
    root.querySelector<HTMLButtonElement>('[aria-label="Close popover"]')!.click();
    await fixture.whenStable();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
    trigger.click();
    await fixture.whenStable();
    const selected = root.querySelectorAll<HTMLInputElement>('app-can-add-select input[type="checkbox"]:checked');
    for (const checkbox of selected) {
      checkbox.click();
      await fixture.whenStable();
    }
    await fixture.whenStable();
    expect(s.wizard.values['Can add']).toEqual([]);
    s.wizard.step = s.wizard.flow.steps.length - 1;
    fixture.componentInstance.reviewCanAdd();
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    expect(s.step.label).toBe('Permissions');
    expect(document.activeElement?.id).toBe('Can add');
    fixture.destroy();
  });
});





