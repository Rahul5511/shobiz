import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { RecordListComponent } from './record-list';
import { WorkspaceService } from '../../data-access/workspace.service';
import { AuthService } from '../../../../core/services/login/platform-admin-session';
import { WORKSPACE_UI_ACTIONS } from '../../models/workspace-ui-actions';
import { RecordCardComponent } from '../../../components/platform-admin/ui.components';

describe('Event list filters and actions', () => {
  let s: WorkspaceService;
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [RecordListComponent],
      providers: [
        WorkspaceService,
        {
          provide: AuthService,
          useValue: {
            session: { name: 'Admin', email: 'superadmin@demo.local', role: 'Super User' },
            users: [],
          },
        },
        { provide: WORKSPACE_UI_ACTIONS, useValue: {} },
      ],
    });
    s = TestBed.inject(WorkspaceService);
    const seed = s.rows.Events[0];
    s.rows.Clients = [
      { id: 'a', values: ['Client A'], details: { 'Company Name': 'Client A' } },
      { id: 'b', values: ['Client B'], details: { 'Company Name': 'Client B' } },
    ];
    s.rows.Events = [
      ['A', 'Client A', 'Upcoming'],
      ['B', 'Client A', 'Completed'],
      ['C', 'Client B', 'Upcoming'],
    ].map(([name, client, status]) => ({
      ...structuredClone(seed),
      id: name,
      values: ['Roadshow ' + name, client, 'Mumbai', 'Confirmed', status],
      details: { ...seed.details, Client: client, Stage: 'Confirmed', 'Event Status': status },
    }));
    s.nav('Events');
  });
  it('reveals the related DRF panel even when the same event is opened again', async () => {
    const fixture = TestBed.createComponent(RecordListComponent);
    await fixture.whenStable();
    s.recordLink(s.rows.Events[0], 'DRF');
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    const panel = fixture.nativeElement.querySelector(
      '[aria-labelledby="related-panel-title"]',
    ) as HTMLElement;
    expect(panel).not.toBeNull();
    expect(panel.textContent).toContain('DRF');
    expect(document.activeElement).toBe(panel);
    const scroll = vi.fn();
    panel.scrollIntoView = scroll;
    s.recordLink(s.rows.Events[0], 'DRF');
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    expect(scroll).toHaveBeenCalled();
  });
  it('groups filters inside the table header and clears every filter and search from one action', async () => {
    const fixture = TestBed.createComponent(RecordListComponent);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const bar = root.querySelector('[aria-label="Event filters"]')!;
    expect(bar.closest('.record-header')).not.toBeNull();
    const filters = bar.querySelectorAll('select');
    expect(filters).toHaveLength(3);
    expect(root.querySelectorAll('select').length).toBe(4); // Three filters plus page size.
    expect(root.querySelector('[aria-label="Other actions"]')).toBeNull();
    expect(root.textContent).not.toContain('Sort by Event Date');
    expect(
      Array.from(root.querySelectorAll('button')).filter(
        (button) => button.textContent?.trim() === 'Create New Event',
      ),
    ).toHaveLength(1);
    const table = fixture.debugElement.query(By.directive(RecordCardComponent))
      .componentInstance as RecordCardComponent;
    const choose = async (index: number, value: string) => {
      filters[index].value = value;
      filters[index].dispatchEvent(new Event('change', { bubbles: true }));
      await fixture.whenStable();
    };
    await choose(0, 'Client A');
    await choose(1, 'Confirmed');
    table.page = 2;
    await choose(2, 'Upcoming');
    expect(table.page).toBe(1);
    expect(table.filtered.map((row) => row.id)).toEqual(['A']);
    table.query = 'Roadshow';
    table.secondary = 'Client A';
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    const clears = Array.from(root.querySelectorAll('button')).filter(
      (button) => button.textContent?.trim() === 'Clear filters',
    );
    expect(clears).toHaveLength(1);
    clears[0].click();
    await fixture.whenStable();
    expect(s.eventClientFilter).toBe('');
    expect(s.eventStageFilter).toBe('');
    expect(table.status).toBe('All');
    expect(table.query).toBe('');
    expect(table.secondary).toBe('');
    expect(table.filtered).toHaveLength(3);
    await choose(1, 'Pitch');
    expect(table.filtered).toHaveLength(0);
    expect(
      Array.from(root.querySelectorAll('button')).filter(
        (button) => button.textContent?.trim() === 'Clear filters',
      ),
    ).toHaveLength(1);
  });
  it('retains the shared Status and Clear controls on other entity lists', async () => {
    s.nav('Clients');
    const fixture = TestBed.createComponent(RecordListComponent);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[aria-label="Event filters"]')).toBeNull();
    expect(root.querySelector('.search-grid select')).not.toBeNull();
    expect(root.querySelector('.search-grid .clear')).not.toBeNull();
  });
});
