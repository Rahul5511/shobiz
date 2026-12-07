import { TestBed } from '@angular/core/testing';
import { EventDashboardComponent } from './event-dashboard.component';
import { WorkspaceService } from '../../../../shared/workspace/data-access/workspace.service';
import { AuthService } from '../../../../core/services/login/platform-admin-session';

describe('Approved event-detail capabilities', () => {
  const originalShow = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal');
  const originalClose = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'close');
  beforeEach(() => {
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true,
      value: function (this: HTMLDialogElement) {
        this.open = true;
      },
    });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', {
      configurable: true,
      value: function (this: HTMLDialogElement) {
        this.open = false;
      },
    });
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [EventDashboardComponent],
      providers: [
        WorkspaceService,
        {
          provide: AuthService,
          useValue: {
            session: { name: 'Admin', email: 'superadmin@demo.local', role: 'Super User' },
            users: [
              {
                name: 'Existing executive',
                email: 'existing-executive@example.com',
                roles: ['Event Executive'],
              },
            ],
            upsertDemoUser: vi.fn(),
          },
        },
      ],
    });
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
    if (originalShow) Object.defineProperty(HTMLDialogElement.prototype, 'showModal', originalShow);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
    if (originalClose) Object.defineProperty(HTMLDialogElement.prototype, 'close', originalClose);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
  });
  it('opens the shared drawer directly from the log action and closes on Escape', async () => {
    const state = TestBed.inject(WorkspaceService);
    state.openTask('Requirements', state.rows.Events[0]);
    const fixture = TestBed.createComponent(EventDashboardComponent);
    fixture.componentRef.setInput('detail', true);
    await fixture.whenStable();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    expect(dialog.open).toBe(true);
    expect(dialog.getAttribute('aria-label')).toBe('Client Requirements Log');
    expect(dialog.textContent).toContain('Add log entry');
    expect(dialog.textContent).toContain('Log entries');
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    await fixture.whenStable();
    expect(dialog.open).toBe(false);
    const trigger = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.trim() === 'Client Requirements Log')!;
    trigger.click();
    await fixture.whenStable();
    expect(dialog.open).toBe(true);
  });
  it('lets a read-only role open and view the log without adding entries', async () => {
    const state = TestBed.inject(WorkspaceService);
    const access = state.effectiveAccess;
    vi.spyOn(state, 'effectiveAccess', 'get').mockReturnValue({
      ...access,
      permissions: { ...access.permissions, 'client-requirements-log': 'V' },
    });
    state.openTask('Requirements', state.rows.Events[0]);
    const fixture = TestBed.createComponent(EventDashboardComponent);
    fixture.componentRef.setInput('detail', true);
    await fixture.whenStable();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    expect(dialog.open).toBe(true);
    expect(dialog.textContent).toContain('Log entries');
    expect(dialog.querySelector('form')).toBeNull();
    fixture.componentInstance.remarks = 'Forbidden';
    await fixture.componentInstance.append({ value: '' } as HTMLInputElement);
    expect(fixture.componentInstance.state.log).toEqual([]);
    vi.spyOn(state, 'effectiveAccess', 'get').mockReturnValue({
      ...access,
      permissions: { ...access.permissions, 'client-requirements-log': 'N' },
    });
    state.requirementsFocus = false;
    state.openTask('Requirements', state.rows.Events[0]);
    expect(state.requirementsFocus).toBe(false);
    expect(state.error).toContain('cannot view');
  });
  it('shows initial remarks, appends a later entry and retains legacy logs when migrating storage', async () => {
    const state = TestBed.inject(WorkspaceService);
    const event = state.rows.Events[0];
    const initial = {
      remarks: 'Initial brief',
      author: 'Admin',
      at: '2026-12-07T06:00:00Z',
      city: '',
      files: [],
    };
    event.details['Client Requirements Log'] = [initial];
    state.nav('Events');
    state.viewRecord(event);
    const fixture = TestBed.createComponent(EventDashboardComponent);
    fixture.componentRef.setInput('detail', true);
    fixture.detectChanges();
    const page = fixture.componentInstance;
    expect(page.state.log).toEqual([initial]);
    page.remarks = 'Later request';
    await page.append({ value: '' } as HTMLInputElement);
    expect(page.state.log.map((entry) => entry.remarks)).toEqual([
      'Initial brief',
      'Later request',
    ]);
    expect(event.details['Client Requirements Log']).toHaveLength(2);
    delete event.details['Client Requirements Log'];
    expect(page.state.log).toHaveLength(2);
    page.remarks = 'After migration';
    await page.append({ value: '' } as HTMLInputElement);
    expect(event.details['Client Requirements Log']).toHaveLength(3);
  });
  it('fills executive suggestions, saves new executives and explains duplicates', () => {
    const state = TestBed.inject(WorkspaceService);
    state.nav('Events');
    state.viewRecord(state.rows.Events[0]);
    const fixture = TestBed.createComponent(EventDashboardComponent);
    fixture.componentRef.setInput('detail', true);
    fixture.detectChanges();
    const page = fixture.componentInstance;
    page.executiveChanged('existing-executive@example.com');
    expect(page.name).toBe('Existing executive');
    expect(page.email).toBe('existing-executive@example.com');
    page.addExecutive();
    expect(
      page.state.executives.some((person) => person.email === 'existing-executive@example.com'),
    ).toBe(true);
    page.name = 'Duplicate';
    page.email = ' EXISTING-EXECUTIVE@example.com ';
    page.addExecutive();
    expect(page.error).toBe('This executive has already been added to the event.');
    page.executiveChanged('New executive');
    page.email = 'new-executive@example.com';
    page.addExecutive();
    expect(
      page.state.executives.some((person) => person.email === 'new-executive@example.com'),
    ).toBe(true);
  });
  it('offers event creation to Admin in the empty event view', () => {
    const state = TestBed.inject(WorkspaceService);
    state.rows.Events = [];
    const fixture = TestBed.createComponent(EventDashboardComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No events match this view.');
    expect(fixture.nativeElement.textContent).toContain('Add New Event');
  });
  it('allows requirements and executive management while retaining scheduling restrictions', async () => {
    const state = TestBed.inject(WorkspaceService);
    state.nav('Events');
    state.viewRecord(state.rows.Events[0]);
    const fixture = TestBed.createComponent(EventDashboardComponent);
    fixture.componentRef.setInput('detail', true);
    fixture.detectChanges();
    const page = fixture.componentInstance;
    expect(page.canWriteLog).toBe(true);
    expect(page.canManageExecutives).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Add log entry');
    expect(fixture.nativeElement.textContent).not.toContain('Save schedule');
    page.remarks = 'Approved requirement';
    await page.append({ value: '' } as HTMLInputElement);
    fixture.detectChanges();
    expect(page.state.log[0].remarks).toBe('Approved requirement');
    expect(fixture.nativeElement.textContent).toContain('Approved requirement');
  });
  it('keeps failed log writes out of the saved event history', async () => {
    const state = TestBed.inject(WorkspaceService);
    state.nav('Events');
    state.viewRecord(state.rows.Events[0]);
    const fixture = TestBed.createComponent(EventDashboardComponent);
    fixture.componentRef.setInput('detail', true);
    fixture.detectChanges();
    const page = fixture.componentInstance;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    page.remarks = 'Not persisted';
    await page.append({ value: '' } as HTMLInputElement);
    expect(page.state.log).toEqual([]);
    expect(page.busy).toBe(false);
    expect(page.error).toContain('storage');
  });
});
