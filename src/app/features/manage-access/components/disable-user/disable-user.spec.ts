import { TestBed } from '@angular/core/testing';
import { AuthService } from '../../../../core/services/login/platform-admin-session';
import { WorkspaceService } from '../../../../shared/workspace/data-access/workspace.service';
import { DisableUserDialog } from './disable-user';

describe('Disable user modal handover', () => {
  let s: WorkspaceService;
  const originalShow = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal');
  const originalClose = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'close');
  const auth = {
    session: { name: 'Admin', email: 'superadmin@demo.local', roles: ['Super User'] },
    users: [],
    upsertDemoUser: vi.fn(),
    logout: vi.fn(),
  };
  const user = (id: string, name: string, roles = ['Account Manager']) => ({
    id,
    values: [name, `${id}@example.com`, roles.join(', '), 'Assigned', 'Active'],
    details: { Roles: roles },
    history: [],
    flow: 'Admin',
  });
  const source = () => s.rows.Admin.find((row: any) => row.id === 'source');
  const handover = (ids = s.disableAssignments.map((item) => item.id)) => ({
    receiverId: 'receiver',
    assignmentIds: ids,
    transferAddedUsers: true,
    reason: 'Left the company',
  });

  beforeEach(() => {
    // jsdom does not implement the native dialog API; browser focus behavior is not asserted here.
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true,
      value() {
        this.setAttribute('open', '');
      },
    });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', {
      configurable: true,
      value() {
        this.removeAttribute('open');
      },
    });
    localStorage.clear();
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      imports: [DisableUserDialog],
      providers: [WorkspaceService, { provide: AuthService, useValue: auth }],
    });
    s = TestBed.inject(WorkspaceService);
    s.rows.Admin = [
      s.userRow('superadmin@demo.local'),
      user('source', 'Source User'),
      user('receiver', 'Receiving User'),
      user('wrong-role', 'Wrong Role', ['Telecaller']),
      { ...user('child', 'Added User'), addedBy: 'source@example.com' },
    ];
    s.rows.Clients = [
      {
        id: 'client',
        values: ['Client One', '', 'Source User', '', 'Active'],
        details: { 'Account Manager': 'Source User' },
      },
    ];
    s.rows.Events = [];
    s.rows.Assignment = [];
    s.regs = [];
    s.key = 'Admin';
    s.view = 'list';
    s.beginDisable(source());
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    if (originalShow) Object.defineProperty(HTMLDialogElement.prototype, 'showModal', originalShow);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
    if (originalClose) Object.defineProperty(HTMLDialogElement.prototype, 'close', originalClose);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
    vi.restoreAllMocks();
  });

  it('transfers work and added users, records the reason and disables in one commit', () => {
    s.confirmDisable(handover());
    expect(source().values[4]).toBe('Disabled');
    expect(s.rows.Clients[0].details['Account Manager']).toBe('Receiving User');
    expect(s.rows.Admin.find((row: any) => row.id === 'child').addedBy).toBe(
      'receiver@example.com',
    );
    expect(source().history.at(-1)).toMatchObject({
      Action: 'Disabled',
      Reason: 'Left the company',
    });
    expect(s.pendingAssignments).toEqual([]);
    expect(s.disableTarget).toBeNull();
    expect(s.view).toBe('list');
    expect(auth.upsertDemoUser).toHaveBeenCalledWith(
      'source@example.com',
      'Source User',
      ['Account Manager'],
      'Email & Password',
      'Disabled',
    );
  });

  it('queues unchecked work and can reassign it later', () => {
    const assignment = s.disableAssignments[0];
    s.confirmDisable({ ...handover([]), transferAddedUsers: false, receiverId: '' });
    expect(source().values[4]).toBe('Disabled');
    expect(s.rows.Clients[0].details['Account Manager']).toBe('');
    expect(s.pendingAssignments).toEqual([
      expect.objectContaining({ id: assignment.id, previousUser: 'source@example.com' }),
    ]);
    expect(s.rows.Admin.find((row: any) => row.id === 'child').addedBy).toBe('source@example.com');
    s.assignPending(s.pendingAssignments[0], 'receiver');
    expect(s.rows.Clients[0].details['Account Manager']).toBe('Receiving User');
    expect(s.pendingAssignments).toHaveLength(0);
  });

  it('rejects wrong-role, self, inactive and stale receivers without changing work', () => {
    for (const receiverId of ['wrong-role', 'source', 'missing']) {
      s.confirmDisable({ ...handover(), receiverId });
      expect(s.error).toContain('qualified');
      expect(source().values[4]).toBe('Active');
      expect(s.rows.Clients[0].details['Account Manager']).toBe('Source User');
    }
    s.rows.Admin.find((row: any) => row.id === 'receiver').values[4] = 'Disabled';
    s.confirmDisable(handover());
    expect(source().values[4]).toBe('Active');
    s.confirmDisable({ ...handover(), assignmentIds: ['missing'] });
    expect(source().values[4]).toBe('Active');
  });

  it('rolls back transfers, attribution and account status when persistence fails', () => {
    vi.spyOn(s, 'persist').mockImplementation(() => {
      s.error = 'Storage full';
      return false;
    });
    s.confirmDisable(handover());
    expect(source().values[4]).toBe('Active');
    expect(s.rows.Clients[0].details['Account Manager']).toBe('Source User');
    expect(s.rows.Admin.find((row: any) => row.id === 'child').addedBy).toBe('source@example.com');
    expect(s.disableTarget?.id).toBe('source');
    expect(s.pendingAssignments).toEqual([]);
    expect(auth.upsertDemoUser).not.toHaveBeenCalled();
  });

  it('prevents added-user handover to a descendant and preserves an acyclic hierarchy', () => {
    expect(s.disableReceivers(s.disableAssignments, true).some((row) => row.id === 'child')).toBe(
      false,
    );
    s.confirmDisable({ ...handover(), receiverId: 'child' });
    expect(s.error).toContain('qualified');
    expect(source().values[4]).toBe('Active');
    expect(s.rows.Admin.find((row: any) => row.id === 'child').addedBy).toBe('source@example.com');
  });

  it('rejects assignments removed while the modal was open', () => {
    const selection = handover();
    s.rows.Clients = [];
    s.confirmDisable(selection);
    expect(s.error).toContain('changed');
    expect(source().values[4]).toBe('Active');
  });

  it('refreshes newly added work for review instead of silently queuing unseen assignments', () => {
    const selection = handover();
    s.rows.Clients.push({
      id: 'new-client',
      values: ['New client', '', 'Source User', '', 'Active'],
      details: { 'Account Manager': 'Source User' },
    });
    s.confirmDisable(selection);
    expect(s.error).toContain('changed');
    expect(s.disableAssignments).toHaveLength(2);
    expect(source().values[4]).toBe('Active');
    expect(s.pendingAssignments).toEqual([]);
    expect(s.rows.Clients[0].details['Account Manager']).toBe('Source User');
  });

  it('rolls back work when the authentication registry rejects disabling', () => {
    auth.upsertDemoUser.mockImplementationOnce(() => {
      throw new Error('Registry failure');
    });
    s.confirmDisable(handover());
    expect(source().values[4]).toBe('Active');
    expect(s.rows.Clients[0].details['Account Manager']).toBe('Source User');
    expect(s.disableTarget?.id).toBe('source');
  });

  it('keeps last-administrator and manage-user permission checks at confirmation', () => {
    s.disableTarget = s.userRow('superadmin@demo.local');
    s.confirmDisable({ ...handover([]), transferAddedUsers: false });
    expect(s.error).toContain('last active');
    s.beginDisable(source());
    vi.spyOn(s, 'can').mockReturnValue(false);
    s.confirmDisable(handover());
    expect(source().values[4]).toBe('Active');
    expect(s.rows.Clients[0].details['Account Manager']).toBe('Source User');
  });

  it('renders one modal, filters receivers, and cancels without mutations', async () => {
    const fixture = TestBed.createComponent(DisableUserDialog);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('dialog')?.open).toBe(true);
    expect(root.textContent).toContain("Hand over Source User's work");
    const select = root.querySelector('select')!;
    expect(Array.from(select.options).map((option) => option.value)).toContain('receiver');
    expect(Array.from(select.options).map((option) => option.value)).not.toContain('wrong-role');
    expect(root.querySelector('button[type="submit"]')?.hasAttribute('disabled')).toBe(true);
    root.querySelector<HTMLButtonElement>('button[aria-label="Close dialog"]')!.click();
    expect(s.disableTarget).toBeNull();
    expect(source().values[4]).toBe('Active');
    expect(s.rows.Clients[0].details['Account Manager']).toBe('Source User');
    fixture.destroy();
  });

  it('shows three directly added users with a checked row and the selected receiving user name', async () => {
    s.rows.Admin.push(
      { ...user('second-child', 'Second Added User'), addedBy: ' SOURCE@EXAMPLE.COM ' },
      { ...user('third-child', 'Third Added User'), addedBy: 'source@example.com' },
      { ...user('unrelated', 'Unrelated User'), addedBy: 'another@example.com' },
    );
    const fixture = TestBed.createComponent(DisableUserDialog);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const checkbox = root.querySelector<HTMLInputElement>('input[name="addedUsers"]')!;
    expect(checkbox.checked).toBe(true);
    expect(checkbox.closest('label')?.textContent?.replace(/\s+/g, ' ')).toContain(
      '3 users they added',
    );
    expect(checkbox.closest('label')?.textContent).toContain('the receiving user you select');
    const select = root.querySelector<HTMLSelectElement>('#disable-receiver')!;
    select.value = 'receiver';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await fixture.whenStable();
    expect(checkbox.closest('label')?.textContent).toContain(
      'Their Added by changes to Receiving User.',
    );
    fixture.componentInstance.submit();
    expect(s.rows.Admin.filter((row: any) => row.addedBy === 'receiver@example.com')).toHaveLength(
      3,
    );
    expect(s.rows.Admin.find((row: any) => row.id === 'unrelated').addedBy).toBe(
      'another@example.com',
    );
    fixture.destroy();
  });

  it('explains and preserves attribution when the added-users checkbox is unchecked', async () => {
    const fixture = TestBed.createComponent(DisableUserDialog);
    await fixture.whenStable();
    const checkbox = fixture.nativeElement.querySelector(
      'input[name="addedUsers"]',
    ) as HTMLInputElement;
    checkbox.click();
    await fixture.whenStable();
    expect(checkbox.checked).toBe(false);
    expect(checkbox.closest('label')?.textContent).toContain(
      'Their Added by stays as Source User.',
    );
    fixture.componentInstance.receiverId = 'receiver';
    fixture.componentInstance.submit();
    expect(s.rows.Admin.find((row: any) => row.id === 'child').addedBy).toBe('source@example.com');
    fixture.destroy();
  });

  it('disables a user without work directly from the modal', async () => {
    s.rows.Clients = [];
    s.rows.Admin = s.rows.Admin.filter((row: any) => row.id !== 'child');
    s.beginDisable(source());
    const fixture = TestBed.createComponent(DisableUserDialog);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('select')).toBeNull();
    fixture.componentInstance.submit();
    expect(source().values[4]).toBe('Disabled');
    fixture.destroy();
  });

  it('lets users adjust work groups when no receiver qualifies for mixed work', async () => {
    s.regs = [{ id: 'call', event: 'Open event', telecaller: 'Source User' }];
    s.beginDisable(source());
    const fixture = TestBed.createComponent(DisableUserDialog);
    await fixture.whenStable();
    const modal = fixture.componentInstance;
    expect(modal.receivers).toEqual([]);
    expect(fixture.nativeElement.textContent).toContain('No active user is qualified');
    modal.events = false;
    modal.selectionChanged();
    expect(modal.receivers.some((row) => row.id === 'receiver')).toBe(true);
    modal.receiverId = 'receiver';
    modal.reason = ' Left the company ';
    modal.submit();
    expect(source().values[4]).toBe('Disabled');
    expect(s.rows.Clients[0].details['Account Manager']).toBe('Receiving User');
    expect(s.pendingAssignments).toEqual([expect.objectContaining({ kind: 'Calling' })]);
    expect(source().history.at(-1)).toMatchObject({ Reason: 'Left the company' });
    fixture.destroy();
  });
});
