import { TestBed } from '@angular/core/testing';
import { RecordReviewComponent } from './record-review';
import { WorkspaceService } from '../../data-access/workspace.service';
import { AuthService } from '../../../../core/services/login/platform-admin-session';

describe('Executive details review', () => {
  let s: WorkspaceService;
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [RecordReviewComponent],
      providers: [
        WorkspaceService,
        {
          provide: AuthService,
          useValue: {
            session: { name: 'Admin', email: 'superadmin@demo.local', role: 'Super User' },
            users: [],
          },
        },
      ],
    });
    s = TestBed.inject(WorkspaceService);
  });
  const executiveTable = (root: HTMLElement) =>
    Array.from(root.querySelectorAll('dt'))
      .find((node) => node.textContent?.trim().startsWith('Executive details'))!
      .nextElementSibling!.querySelector('table')!;

  it('shows readable headings and maps saved executive values by property instead of object order', async () => {
    const event = s.rows.Events[0];
    event.details['Executive details'] = [
      {
        email: 'alex@example.com',
        phone1: '',
        designation: '',
        name: 'Alex',
        portalAccess: '',
        extra: [],
      },
      { name: 'Sam', extra: [], email: 'sam@example.com', phone2: '' },
    ];
    const before = JSON.stringify(event.details['Executive details']);
    s.nav('Events');
    s.viewRecord(event);
    const fixture = TestBed.createComponent(RecordReviewComponent);
    await fixture.whenStable();
    const table = executiveTable(fixture.nativeElement);
    expect(
      Array.from(table.querySelectorAll('th')).map((node) => node.textContent?.trim()),
    ).toEqual(['Name', 'Email']);
    expect(
      Array.from(table.querySelectorAll('tbody tr')).map((row) =>
        Array.from(row.querySelectorAll('td')).map((cell) => cell.textContent?.trim()),
      ),
    ).toEqual([
      ['Alex', 'alex@example.com'],
      ['Sam', 'sam@example.com'],
    ]);
    expect(JSON.stringify(event.details['Executive details'])).toBe(before);
  });
  it('shows an empty table when no executives are assigned in the form review', async () => {
    s.openTask('Events');
    const fixture = TestBed.createComponent(RecordReviewComponent);
    await fixture.whenStable();
    const table = executiveTable(fixture.nativeElement);
    expect(table.querySelectorAll('th')).toHaveLength(2);
    expect(table.textContent).toContain('No records to display');
  });
  it('supports legacy executive names without inventing email addresses', () => {
    const event = s.rows.Events[0];
    delete event.details['Executive details'];
    event.details['Event Executives'] = ['Legacy executive'];
    s.nav('Events');
    s.viewRecord(event);
    const fixture = TestBed.createComponent(RecordReviewComponent);
    expect(fixture.componentInstance.executiveRows).toEqual([['Legacy executive', 'Not provided']]);
  });
});
