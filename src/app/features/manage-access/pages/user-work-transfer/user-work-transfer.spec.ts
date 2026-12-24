import { TestBed } from '@angular/core/testing';
import { WorkspaceService } from '../../../../shared/workspace/data-access/workspace.service';
import { AuthService } from '../../../../core/services/login/platform-admin-session';
import { UserWorkTransferPage } from './user-work-transfer';
import { DisableUserDialog } from '../../components/disable-user/disable-user';
import { UsersPage } from '../users/users';
import { WORKSPACE_UI_ACTIONS } from '../../../../shared/workspace/models/workspace-ui-actions';

describe('Transfer work before disabling a user', () => {
  let s: WorkspaceService;
  const auth = {
    session: { name: 'Admin', email: 'superadmin@demo.local', roles: ['Super User'] },
    users: [],
    upsertDemoUser: vi.fn(),
    logout: vi.fn(),
  };
  const user = (id: string, name: string, role: string) => ({
    id,
    values: [name, id + '@example.com', role, 'Assigned', 'Active'],
    details: { Roles: [role] },
    history: [],
    flow: 'Admin',
  });
  const source = () => s.rows.Admin.find((row: any) => row.id === 'source');
  const begin = () => {
    s.beginDisable(source());
    s.openWorkTransfer();
  };

  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      imports: [UserWorkTransferPage, DisableUserDialog, UsersPage],
      providers: [
        WorkspaceService,
        { provide: AuthService, useValue: auth },
        { provide: WORKSPACE_UI_ACTIONS, useValue: {} },
      ],
    });
    s = TestBed.inject(WorkspaceService);
    const admin = s.userRow('superadmin@demo.local');
    s.rows.Admin = [
      admin,
      user('source', 'Source User', 'Account Manager'),
      user('alice', 'Alice Receiver', 'Account Manager'),
      user('bob', 'Bob Receiver', 'Account Manager'),
      user('executive', 'Event Receiver', 'Event Executive'),
      user('caller', 'Calling Receiver', 'Telecaller'),
    ];
    s.rows.Clients = ['One', 'Two'].map((name, index) => ({
      id: 'client-' + index,
      values: ['Client ' + name, '', 'Source User', '', 'Active'],
      details: { 'Account Manager': 'Source User' },
    }));
    s.rows.Events = [
      {
        id: 'event',
        values: ['Open Event', 'Client One', 'Mumbai', 'Confirmed', 'Upcoming'],
        details: {
          Client: 'Client One',
          'Event Status': 'Upcoming',
          'Event Executives': ['Source User'],
          'Executive details': [{ name: 'Source User', email: 'source@example.com' }],
        },
      },
    ];
    s.rows.Assignment = [];
    s.rows.CallingAssign = [];
    s.regs = [];
    s.nav('Admin');
  });
  afterEach(() => vi.restoreAllMocks());

  it('allows partial transfers, repeats the blocking flow, and requires a final manual disable', () => {
    begin();
    const first = s.workTransferAssignments.find((item) => item.title === 'Client One')!;
    expect(s.transferSelectedWork({ [first.id]: 'alice' })).toBe(true);
    expect(source().values[4]).toBe('Active');
    expect(s.workTransferProgress).toMatchObject({ transferred: 1, remaining: 2 });
    expect(s.rows.Clients[0].details['Account Manager']).toBe('Alice Receiver');
    expect(s.rows.Clients[0].values[2]).toBe('Alice Receiver');
    expect(auth.upsertDemoUser).not.toHaveBeenCalled();
    s.beginDisable(source());
    expect(s.disableAssignments).toHaveLength(2);
    s.confirmDisable();
    expect(s.error).toContain('Transfer all active work');
    expect(source().values[4]).toBe('Active');
    s.openWorkTransfer();
    const choices = Object.fromEntries(
      s.workTransferAssignments.map((item) => [
        item.id,
        item.kind === 'Client' ? 'bob' : 'executive',
      ]),
    );
    expect(s.transferSelectedWork(choices)).toBe(true);
    expect(s.workTransferProgress).toMatchObject({ transferred: 3, remaining: 0 });
    expect(source().values[4]).toBe('Active');
    expect(s.rows.Events[0].details['Executive details'][0].email).toBe('executive@example.com');
    s.beginDisable(source());
    expect(s.disableAssignments).toEqual([]);
    s.confirmDisable();
    expect(source().values[4]).toBe('Disabled');
    expect(auth.upsertDemoUser).toHaveBeenCalledTimes(1);
    expect(s.pendingAssignments).toEqual([]);
  });

  it('keeps calling work blocking and permits a qualified different calling receiver', () => {
    s.regs = [{ id: 'call', event: 'Open Event', telecaller: 'Source User' }];
    begin();
    const calling = s.workTransferAssignments.find((item) => item.kind === 'Calling')!;
    expect(s.successorsFor(calling).map((row) => row.id)).toEqual(['caller']);
    expect(s.transferSelectedWork({ [calling.id]: 'caller' })).toBe(true);
    expect(s.regs[0].telecaller).toBe('Calling Receiver');
    expect(source().values[4]).toBe('Active');
    s.beginDisable(source());
    expect(s.disableAssignments).toHaveLength(3);
  });

  it('rejects the source user, an unqualified user, a disabled receiver and stale assignments atomically', () => {
    begin();
    const assignment = s.workTransferAssignments[0];
    expect(s.successorsFor(assignment).some((row) => row.id === 'source')).toBe(false);
    for (const receiver of ['source', 'caller']) {
      expect(s.transferSelectedWork({ [assignment.id]: receiver })).toBe(false);
      expect(s.error).toContain('qualified active user');
    }
    s.rows.Admin.find((row: any) => row.id === 'alice').values[4] = 'Disabled';
    expect(s.transferSelectedWork({ [assignment.id]: 'alice' })).toBe(false);
    expect(s.transferSelectedWork({ 'no-longer-assigned': 'bob' })).toBe(false);
    expect(s.rows.Clients[0].details['Account Manager']).toBe('Source User');
    expect(source().values[4]).toBe('Active');
  });

  it('rechecks work added after the no-assignment confirmation was opened', () => {
    s.rows.Clients = [];
    s.rows.Events = [];
    s.beginDisable(source());
    expect(s.disableAssignments).toEqual([]);
    s.rows.Clients.push({
      id: 'new-client',
      values: ['New Client', '', '', '', 'Active'],
      details: { 'Account Manager': 'Source User' },
    });
    s.confirmDisable();
    expect(source().values[4]).toBe('Active');
    expect(s.disableAssignments).toHaveLength(1);
    expect(auth.upsertDemoUser).not.toHaveBeenCalled();
  });

  it('excludes inactive and completed work while keeping its historical links', () => {
    for (const client of s.rows.Clients) client.values[4] = 'Inactive';
    s.rows.Events[0].details['Event Status'] = 'Completed';
    s.regs = [{ id: 'historical-call', event: 'Open Event', telecaller: 'Source User' }];
    s.beginDisable(source());
    expect(s.disableAssignments).toEqual([]);
    s.confirmDisable();
    expect(source().values[4]).toBe('Disabled');
    expect(s.rows.Clients[0].details['Account Manager']).toBe('Source User');
    expect(s.regs[0].telecaller).toBe('Source User');
  });

  it('rolls back transfers when persistence fails and retains unfinished work on the source', () => {
    begin();
    const item = s.workTransferAssignments[0];
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(s.transferSelectedWork({ [item.id]: 'alice' })).toBe(false);
    expect(s.rows.Clients[0].details['Account Manager']).toBe('Source User');
    expect(source().history).toHaveLength(0);
    expect(source().values[4]).toBe('Active');
    expect(s.view).toBe('user-work-transfer');
    expect(s.error).toContain('storage');
  });

  it('preserves the last active administrator protection at confirmation time', () => {
    const admin = s.userRow('superadmin@demo.local');
    s.beginDisable(admin);
    expect(s.disableTarget).toBeNull();
    expect(s.error).toContain('last active');
  });

  it('shows all assignment types with event and client columns and independent receivers', async () => {
    begin();
    const fixture = TestBed.createComponent(UserWorkTransferPage);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[role="tab"]')).toBeNull();
    expect(
      Array.from(root.querySelectorAll('thead th')).map((cell) => cell.textContent?.trim()),
    ).toEqual(['Event name', 'Client', 'Data count', 'Receiving user']);
    const rows = root.querySelectorAll<HTMLTableRowElement>('tbody tr');
    expect(rows).toHaveLength(3);
    expect(rows[0].cells[0].textContent).toContain('No event');
    expect(rows[0].cells[1].textContent).toContain('Client One');
    expect(rows[0].cells[2].textContent).toContain('Not applicable');
    expect(rows[2].cells[0].textContent).toContain('Open Event');
    expect(rows[2].cells[1].textContent).toContain('Client One');
    expect(rows[2].cells[2].textContent?.trim()).toBe('0');
    const selects = root.querySelectorAll<HTMLSelectElement>('select');
    expect(Array.from(selects[0].options).some((option) => option.value === 'source')).toBe(false);
    selects[0].value = 'alice';
    selects[0].dispatchEvent(new Event('change', { bubbles: true }));
    selects[2].value = 'executive';
    selects[2].dispatchEvent(new Event('change', { bubbles: true }));
    await fixture.whenStable();
    expect(root.textContent).toContain('2 assignments selected');
    expect(selects[0].value).toBe('alice');
    expect(selects[1].value).toBe('');
    expect(selects[2].value).toBe('executive');
    fixture.componentInstance.save();
    await fixture.whenStable();
    expect(s.rows.Clients[0].details['Account Manager']).toBe('Alice Receiver');
    expect(s.rows.Clients[1].details['Account Manager']).toBe('Source User');
    expect(s.rows.Events[0].details['Event Executives']).toEqual(['Event Receiver']);
    fixture.destroy();
  });

  it('resolves event and client context for calling and manager work', () => {
    s.regs = [{ id: 'call', event: 'Open Event', telecaller: 'Source User' }];
    s.rows.Assignment = [
      {
        id: 'manager-work',
        values: ['Manager work'],
        details: { Event: 'Open Event', Managers: ['Source User'] },
      },
    ];
    begin();
    const fixture = TestBed.createComponent(UserWorkTransferPage);
    const page = fixture.componentInstance;
    for (const item of page.assignments.filter(
      (item) => item.kind === 'Calling' || item.entity === 'Assignment',
    )) {
      expect(page.assignmentContext(item)).toEqual({
        event: 'Open Event',
        client: 'Client One',
        dataCount: 1,
      });
    }
    fixture.destroy();
  });

  it('counts all event audience records independently of caller, registration status and other events', async () => {
    s.regs = [
      { id: 'one', event: 'Open Event', telecaller: 'Source User', registered: true },
      { id: 'two', event: 'Open Event', telecaller: 'Calling Receiver', registered: false },
      { id: 'other', event: 'Another Event', telecaller: 'Source User', registered: true },
    ];
    s.rows.Assignment = [
      {
        id: 'manager-work',
        values: ['Manager work'],
        details: { Event: 'Open Event', Managers: ['Source User'] },
      },
    ];
    begin();
    const fixture = TestBed.createComponent(UserWorkTransferPage);
    await fixture.whenStable();
    const page = fixture.componentInstance;
    for (const item of page.assignments.filter(
      (item) => page.assignmentContext(item).event === 'Open Event',
    )) {
      expect(page.assignmentContext(item).dataCount).toBe(2);
    }
    const rows = fixture.nativeElement.querySelectorAll(
      'tbody tr',
    ) as NodeListOf<HTMLTableRowElement>;
    const eventRows = Array.from(rows).filter((row) =>
      row.cells[0].textContent?.includes('Open Event'),
    );
    expect(eventRows).toHaveLength(3);
    expect(eventRows.every((row) => row.cells[2].textContent?.trim() === '2')).toBe(true);
    s.regs.push({ id: 'three', event: 'Open Event', registered: false });
    fixture.changeDetectorRef.detectChanges();
    expect(eventRows.every((row) => row.cells[2].textContent?.trim() === '3')).toBe(true);
    fixture.destroy();
  });

  it('shows one transfer/reassign action for active work and confirmation only after work is clear', async () => {
    s.beginDisable(source());
    const fixture = TestBed.createComponent(DisableUserDialog);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const buttons = Array.from(root.querySelectorAll('button')).map((button) =>
      button.textContent?.trim(),
    );
    expect(buttons).toEqual(['Cancel', 'Transfer / Reassign Work']);
    expect(root.querySelector('select')).toBeNull();
    fixture.destroy();
    s.rows.Clients = [];
    s.rows.Events = [];
    s.beginDisable(source());
    const confirm = TestBed.createComponent(DisableUserDialog);
    await confirm.whenStable();
    expect(confirm.nativeElement.textContent).toContain('Confirm disable');
    expect(confirm.nativeElement.textContent).not.toContain('Transfer / Reassign Work');
    confirm.destroy();
  });

  it('displays the completion status on Users after partial transfer', async () => {
    begin();
    const item = s.workTransferAssignments[0];
    s.transferSelectedWork({ [item.id]: 'alice' });
    const fixture = TestBed.createComponent(UsersPage);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.transfer-snackbar').textContent).toContain(
      '1 assignment transferred',
    );
    expect(fixture.nativeElement.querySelector('.transfer-snackbar').textContent).toContain(
      '2 active assignments remain',
    );
    expect(fixture.nativeElement.textContent).toContain('Continue transfer');
    expect(s.notice).toBe('');
    fixture.nativeElement.querySelector('.transfer-snackbar [ngageAlertAction]').click();
    await fixture.whenStable();
    expect(s.view).toBe('user-work-transfer');
    expect(source().values[4]).toBe('Active');
    fixture.destroy();
  });

  it('dismisses the snackbar without clearing progress or allowing disable with remaining work', async () => {
    begin();
    s.transferSelectedWork({ [s.workTransferAssignments[0].id]: 'alice' });
    const fixture = TestBed.createComponent(UsersPage);
    await fixture.whenStable();
    fixture.nativeElement.querySelector('[aria-label="Dismiss transfer status"]').click();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.transfer-snackbar')).toBeNull();
    expect(s.workTransferProgress).toMatchObject({ transferred: 1, remaining: 2 });
    s.beginDisable(source());
    s.confirmDisable();
    expect(source().values[4]).toBe('Active');
    expect(s.disableAssignments).toHaveLength(2);
    fixture.destroy();
  });

  it('shows completed transfers without a review action and shows a new transfer after dismissal', async () => {
    begin();
    s.transferSelectedWork(
      Object.fromEntries(
        s.workTransferAssignments.map((item) => [
          item.id,
          item.kind === 'Client' ? 'alice' : 'executive',
        ]),
      ),
    );
    const fixture = TestBed.createComponent(UsersPage);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.transfer-snackbar').textContent).toContain(
      'No active assignments remain',
    );
    expect(fixture.nativeElement.querySelector('[ngageAlertAction]')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Review user');
    fixture.nativeElement.querySelector('[aria-label="Dismiss transfer status"]').click();
    await fixture.whenStable();
    expect(s.view).toBe('list');
    expect(fixture.nativeElement.querySelector('.transfer-snackbar')).toBeNull();
    expect(source().values[4]).toBe('Active');
    s.view = 'list';
    s.workTransferProgress = {
      userId: 'source',
      name: 'Source User',
      transferred: 4,
      remaining: 0,
    };
    fixture.changeDetectorRef.detectChanges();
    expect(fixture.nativeElement.querySelector('.transfer-snackbar')).not.toBeNull();
    fixture.destroy();
  });
});
