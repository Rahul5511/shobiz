import { TestBed } from '@angular/core/testing';
import { MasterDataPage } from './master-data';
import { WorkspaceService } from '../../../../shared/workspace/data-access/workspace.service';
import { WORKSPACE_UI_ACTIONS } from '../../../../shared/workspace/models/workspace-ui-actions';
import { AuthService } from '../../../../core/services/login/platform-admin-session';

describe('Master Data entry focus', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        WorkspaceService,
        { provide: WORKSPACE_UI_ACTIONS, useValue: { showQr: vi.fn(), upload: vi.fn() } },
        {
          provide: AuthService,
          useValue: {
            session: { name: 'Admin', email: 'superadmin@demo.local', role: 'Super User' },
            users: [],
          },
        },
      ],
    });
  });
  it('opens individual master screens through sidebar navigation without a category panel', () => {
    const s = TestBed.inject(WorkspaceService);
    s.openMaster();
    const fixture = TestBed.createComponent(MasterDataPage);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.master-navigation')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-countries-page')).toBeTruthy();
    s.nav('Cities');
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(s.key).toBe('Cities');
    expect(fixture.nativeElement.querySelector('app-cities-page')).toBeTruthy();
    expect(s.menus.find((group) => group.title === 'Master Data')?.keys).toEqual(s.m.masters);
  });
});
