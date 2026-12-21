import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { AuthService } from '../../../core/services/login/platform-admin-session';
import { AuthSession } from '../../../core/services/login/auth-session.service';
import { AuthUser } from '../../../core/models/login/login.models';
import {
  mockAgHeadScope,
  AG_HEAD_ENTITIES,
  AG_HEAD_FLOWS,
} from '../../../core/permissions/ag-head-policy';
import { WorkspaceService } from '../../../shared/workspace/data-access/workspace.service';
import { WORKSPACE_COMMAND_HANDLER } from '../../../shared/workspace/models/workspace-command-handler';
import { AgHeadCommands } from './ag-head-commands';
import { agManagers, createAgHeadModel } from '../../../shared/workspace/data-access/ag-head-mock';
import { RoleReportsComponent } from '../../reports-and-tracking/pages/role-reports/role-reports.component';
import { EventDashboardComponent } from '../../events/events';
import { RegistrationPreviewService } from '../../events/events';
import { Router, ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { WorkspaceComponent } from '../../../layouts/platform-admin/platform-admin';
import { RecordListComponent } from '../../../shared/workspace/components/record-list/record-list';
import { WORKSPACE_UI_ACTIONS } from '../../../shared/workspace/models/workspace-ui-actions';
import { RecordFormComponent } from '../../../shared/workspace/components/record-form/record-form';

describe('AG Head acceptance', () => {
  let s: WorkspaceService;
  const user = signal<AuthUser | null>(null);
  beforeEach(() => {
    localStorage.clear();
    user.set({
      id: 'test-ag-head',
      name: 'Portfolio reviewer',
      email: 'reviewer@example.test',
      roles: ['AG Head'],
      agHeadScope: mockAgHeadScope(),
    });
    TestBed.configureTestingModule({
      providers: [
        WorkspaceService,
        { provide: WORKSPACE_UI_ACTIONS, useValue: { showQr: vi.fn(), upload: vi.fn() } },
        {
          provide: Router,
          useValue: {
            url: '/ag-head',
            navigate: vi.fn().mockResolvedValue(true),
            navigateByUrl: vi.fn().mockResolvedValue(true),
          },
        },
        { provide: ActivatedRoute, useValue: { queryParamMap: of(convertToParamMap({})) } },
        {
          provide: AuthService,
          useValue: {
            get session() {
              return user();
            },
            users: [],
          },
        },
        { provide: AuthSession, useValue: { user } },
        { provide: WORKSPACE_COMMAND_HANDLER, useClass: AgHeadCommands },
      ],
    });
    s = TestBed.inject(WorkspaceService);
  });
  function open(key: string) {
    s.openTask(key);
    expect(s.wizard, s.error).toBeTruthy();
  }
  it('renders five matching event columns with aligned actions and a single search/status row', () => {
    s.nav('Events');
    const fixture = TestBed.createComponent(RecordListComponent);
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    const table = page.querySelector<HTMLTableElement>('table');
    expect(table?.tHead?.rows[0].cells).toHaveLength(6);
    expect(table?.tBodies[0].rows[0].cells).toHaveLength(6);
    expect(page.querySelector('[aria-label="Event filters"]')).toBeNull();
    expect(page.querySelectorAll('.search-grid input')).toHaveLength(2);
    expect(page.querySelectorAll('.search-grid select')).toHaveLength(1);
    expect(page.querySelector('[aria-label="Open Client Requirements Log"]')).toBeTruthy();
    expect(page.querySelector('[aria-label="Public registration link and QR"]')).toBeTruthy();
    const search = page.querySelector<HTMLInputElement>('.search-grid input');
    search!.value = 'not an existing event';
    search?.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(page.textContent).toContain('No matching records');
    page.querySelector<HTMLButtonElement>('.search-grid .clear')?.click();
    fixture.detectChanges();
    expect(table?.tBodies[0].rows[0].cells[0].textContent).toContain('Northstar Roadshow');
    expect(s.scopedEvents).toHaveLength(1);
  });
  function value(label: string, value: unknown) {
    s.setField({ label }, value);
  }
  function assignment() {
    open('Assignment');
    value('Assignment coverage', 'Whole event - all cities');
    value('Managers', [agManagers[0].id]);
  }
  function asset(approved = true) {
    open('Assets');
    value('Asset name', 'Invitation');
    value('Version', '1');
    if (approved) {
      value('Approved version', '1');
      value('Client approver', 'Client reviewer');
      value('Evidence', 'evidence/mock-approval');
    }
    s.save();
    expect(s.error).toBe('');
    return s.rows.Assets[0];
  }
  it('uses all fourteen read decisions and exactly eight commands without granting administration or check-in', () => {
    expect(s.entities).toEqual(Object.keys(AG_HEAD_ENTITIES));
    expect(s.flowKeys).toEqual(Object.keys(AG_HEAD_FLOWS));
    expect(s.scopedEvents.map((row) => row.id)).toEqual(['Events-1']);
    for (const key of [
      'Clients',
      'Admin',
      'RoleBuilder',
      'Wishlist',
      'Calling',
      'AttendanceCheckin',
      'Broadcast',
    ]) {
      expect(s.accessible(key)).toBe(false);
      expect(s.can(key)).toBe(false);
    }
    expect(s.menus.flatMap((group) => group.keys)).not.toContain('Clients');
  });
  it('renders every authorized workspace and all seven wizard forms in the reused shell', () => {
    const fixture = TestBed.createComponent(WorkspaceComponent);
    fixture.componentInstance.closeGuide();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('AG Head Dashboard');
    const workspace = fixture.componentInstance.s;
    for (const key of Object.keys(AG_HEAD_ENTITIES)) {
      workspace.nav(key);
      fixture.componentInstance.cdr.detectChanges();
      expect(workspace.key).toBe(key);
      expect(fixture.nativeElement.textContent).toContain(
        ['CallingTracker', 'AttendanceReport'].includes(key)
          ? 'Report'
          : workspace.m.entities[key].label,
      );
    }
    for (const key of Object.keys(AG_HEAD_FLOWS).filter((key) => key !== 'Requirements')) {
      workspace.openTask(key);
      fixture.componentInstance.cdr.detectChanges();
      expect(fixture.nativeElement.textContent).toContain(workspace.wizard.flow.title);
    }
  });
  it('never restores or persists AG Head state through browser data', () => {
    localStorage.setItem(
      'ngage-demo-data',
      JSON.stringify({ rows: { Events: [{ id: 'poison' }] } }),
    );
    const write = vi.spyOn(Storage.prototype, 'setItem');
    assignment();
    s.save();
    expect(s.error).toBe('');
    expect(write).not.toHaveBeenCalled();
    expect(s.scopedEvents[0].id).toBe('Events-1');
    write.mockRestore();
  });
  it('supports whole-event multi-manager assignment with stable IDs and rejects duplicate coverage', () => {
    const initialCount = s.rows.Assignment.length;
    assignment();
    s.save();
    expect(s.error).toBe('');
    const row = s.rows.Assignment[0];
    expect(row.eventId).toBe('Events-1');
    expect(row.cityIds).toEqual(['Cities-1']);
    expect(row.values[4]).toBe('Assigned');
    expect(row.values[0]).toBe(agManagers[0].name);
    expect(row.values[1]).toBe('AG');
    expect(row.values[3]).toBe('Mumbai');
    assignment();
    s.save();
    expect(s.error).toContain('already covers');
    expect(s.rows.Assignment).toHaveLength(initialCount + 1);
  });
  it('rejects prohibited managers, foreign events/cities, stale edits and revoked grants at command time', () => {
    const initialCount = s.rows.Assignment.length;
    assignment();
    value('Manager role', 'DB Manager');
    s.save();
    expect(s.rows.Assignment).toHaveLength(initialCount);
    value('Manager role', 'AG Manager');
    value('Managers', [agManagers[0].id]);
    value('Event', 'Digital Forum 2');
    s.save();
    expect(s.error).toBeTruthy();
    value('Event', 'Northstar Roadshow');
    value('Assignment coverage', 'Selected cities');
    value('City', ['Pune']);
    s.save();
    expect(s.error).toBeTruthy();
    value('Assignment coverage', 'Whole event - all cities');
    value('Managers', [agManagers[0].id]);
    s.save();
    expect(s.error).toBe('');
    const row = s.rows.Assignment[0];
    s.openTask('Assignment', row);
    row.version++;
    s.save();
    expect(s.error).toContain('changed');
    user.set({ ...user()!, agHeadScope: { ...mockAgHeadScope(), permissions: {} } });
    s.save();
    expect(s.error).toContain('cannot be changed');
  });
  it('shows readable manager chips in the assignment selector while retaining stable IDs', () => {
    assignment();
    s.wizard.step = 1;
    s.wizard.visited = 1;
    const fixture = TestBed.createComponent(RecordFormComponent);
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    expect(page.querySelector('[aria-label="Managers"]')).toBeTruthy();
    expect(page.querySelector('[aria-label="Selected managers"]')?.textContent).toContain(
      agManagers[0].name,
    );
    expect(s.value({ label: 'Managers' })).toEqual([agManagers[0].name]);
    expect(s.wizard.values.Managers).toEqual([agManagers[0].id]);
  });
  it('targets sample feedback to the immutable snapshot and excludes email/phone from preview', () => {
    s.sample(s.rows.Sample[0]);
    expect(s.sampleRows.length).toBeGreaterThan(0);
    expect(s.m.sampleHeaders.join(' ')).not.toMatch(/email|phone/i);
    expect(s.sampleRows.every((row: unknown[]) => row.length === 9)).toBe(true);
    expect(s.canExportList('Sample')).toBe(false);
    open('SampleFeedback');
    value('Sample version', 'Sample-1');
    value('Overall decision', 'Request changes');
    value('Remarks', 'Review seniority');
    expect(s.wizard.values.Snapshot).toBe('SN02');
    s.save();
    expect(s.error).toBe('');
    expect(s.rows.Sample.find((row: { id: string }) => row.id === 'Sample-1').values[4]).toBe(
      'Changes requested',
    );
    expect(s.rows.Sample[0].details['Sample ID']).toBe('Sample-1');
  });
  it('preserves distinct asset content fields and validates activation versions', () => {
    const initialCount = s.rows.Assets.length;
    const row = asset();
    expect(row.details.Type).toBe('Emailer');
    expect(row.details['Content type']).toBe('WhatsApp');
    expect(row.values[4]).toBe('Approved');
    open('Assets');
    value('Asset name', 'Follow-up');
    value('Version', '2');
    value('Approved version', '1');
    s.save();
    expect(s.error).toContain('matching version');
    expect(s.rows.Assets).toHaveLength(initialCount + 1);
  });
  it('creates a separately identified response brief linked to an approved event asset', () => {
    const initialCount = s.rows.Assets.length;
    const approved = asset();
    open('ResponseBrief');
    value('Asset', approved.id);
    value('Approval owner', 'Client reviewer');
    value('Registration target', '25');
    value('Attendance target', '20');
    s.save();
    expect(s.error).toBe('');
    expect(s.rows.Assets).toHaveLength(initialCount + 2);
    expect(s.rows.Assets[0].flow).toBe('ResponseBrief');
    expect(s.rows.Assets[0].details.Asset).toBe(approved.id);
    expect(s.rows.Assets[0].eventId).toBe('Events-1');
  });
  it('publishes event overrides with unique field IDs and hidden fields made optional', () => {
    open('RegistrationForm');
    const rules = s.wizard.values['Field rules'];
    rules[6].Required = true;
    value('Form status', 'Published');
    value('Opening date', '2026-01-01');
    value('Closing date', '2027-01-01');
    s.save();
    expect(s.error).toBe('');
    expect(s.configs['Events-1'].rules[6].Required).toBe(false);
    const preview = TestBed.inject(RegistrationPreviewService).find(
      '/northstar/northstar-roadshow/registration',
    );
    expect(preview?.config.status).toBe('Published');
    expect(new Set(preview?.config.rules.map((rule) => rule.id)).size).toBe(7);
    open('RegistrationForm');
    value('Event', 'Client default');
    s.save();
    expect(s.error).toBeTruthy();
  });
  it('records a client decision by registration ID with independent confirmation and attendance', () => {
    const registration = s.regs.find((row) => row.registered && row.approval === 'Pending');
    expect(registration).toBeTruthy();
    const attendance = registration.attendance,
      confirmation = registration.confirmation;
    open('RegApproval');
    value('Registrant', registration.id);
    value('Decision', 'Approved');
    value('Approver', 'Client reviewer');
    value('Evidence', 'evidence/client-reply');
    value('Remarks', 'Meets criteria');
    s.save();
    expect(s.error).toBe('');
    expect(registration.approval).toBe('Approved');
    expect(registration.attendance).toBe(attendance);
    expect(registration.confirmation).toBe(confirmation);
    expect(registration.history).toHaveLength(1);
    expect(registration.decidedAt).toBeTruthy();
    expect(
      s.rows.Registration.find((row: { id: string }) => row.id === registration.id).values[4],
    ).toBe('Approved');
  });
  it('rejects stale registration decisions and retains entered evidence for correction', () => {
    const registration = s.regs.find((row) => row.registered && row.approval === 'Pending');
    open('RegApproval');
    value('Registrant', registration.id);
    value('Decision', 'Approved');
    value('Approver', 'Client reviewer');
    value('Evidence', 'evidence/client-reply');
    value('Remarks', 'Meets criteria');
    registration.version++;
    s.save();
    expect(s.error).toContain('changed');
    expect(registration.approval).toBe('Pending');
    expect(s.wizard.values.Evidence).toBe('evidence/client-reply');
  });
  it('restores drafts within the same user/event/task and keeps duplicate labels out of review', () => {
    open('Assets');
    value('Asset name', 'Retained draft');
    s.saveDraft();
    s.cancel();
    open('Assets');
    expect(s.wizard.values['Asset name']).toBe('Retained draft');
    const model = createAgHeadModel();
    for (const key of Object.keys(AG_HEAD_FLOWS)) {
      const labels = model.flows[key].steps.flatMap((step: { fields: { label: string }[] }) =>
        step.fields.map((field) => field.label),
      );
      expect(new Set(labels).size, key).toBe(labels.length);
    }
  });
  it('clears drafts and selection when the session identity or portfolio changes', () => {
    open('Assets');
    value('Asset name', 'Private draft');
    s.saveDraft();
    user.set({ ...user()!, id: 'another-user', agHeadScope: { ...mockAgHeadScope(), events: [] } });
    TestBed.tick();
    expect(s.wizard).toBeNull();
    expect(s.selected).toBeNull();
    expect(s.drafts).toEqual({});
    expect(s.scopedEvents).toEqual([]);
  });
  it('clears terminal timestamps on a client hold and keeps its audit history', () => {
    const registration = s.regs.find((row) => row.registered && row.approval === 'Pending');
    registration.decidedAt = '2026-11-01';
    registration.decidedBy = 'Old actor';
    registration.clientApprover = 'Old approver';
    open('RegApproval');
    value('Registrant', registration.id);
    value('Decision', 'On Hold');
    value('Approver', 'Client reviewer');
    value('Evidence', 'evidence/hold');
    value('Remarks', 'Review later');
    s.save();
    expect(s.error).toBe('');
    expect(registration.approval).toBe('On Hold');
    expect(registration.decidedAt).toBe('');
    expect(registration.clientApprover).toBe('');
    expect(registration.history).toHaveLength(1);
  });
  it('keeps out-of-scope facts out of all summary reports and denies revoked exports', () => {
    s.regs.push({ ...s.regs[0], id: 'foreign', eventId: 'Events-2', event: 'Digital Forum 2' });
    const report = TestBed.runInInjectionContext(() => new RoleReportsComponent());
    expect(report.catalog.slice(0, 4).map((item) => item.key)).toEqual([
      'registrations',
      'confirmations',
      'reconciliation',
      'calls',
    ]);
    expect(report.facts().every((fact) => fact.event === 'Northstar Roadshow')).toBe(true);
    user.set({ ...user()!, agHeadScope: { ...mockAgHeadScope(), summaryExport: false } });
    report.download(true);
    expect(report.error).toContain('not permitted');
  });
  it('appends requirements with trusted session author, and denies foreign cities', async () => {
    s.openRequirements(s.scopedEvents[0]);
    const fixture = TestBed.createComponent(EventDashboardComponent);
    const log = fixture.componentInstance;
    log.detail = true;
    log.remarks = 'Additional audience criteria';
    log.logCity = 'Pune';
    await log.append(document.createElement('input'));
    expect(log.error).toContain('city');
    log.logCity = 'Mumbai';
    await log.append(document.createElement('input'));
    expect(s.rows.Events[0].details['Client Requirements Log']).toHaveLength(1);
    expect(s.rows.Events[0].details['Client Requirements Log'][0].author).toBe(
      'Portfolio reviewer',
    );
    expect(localStorage.getItem('ngage-event-dashboard')).toBeNull();
  });
});
