import {
  NgageNav,
  NgageButton,
  NgageInput,
} from '../../../../shared/design-system/index';
import { Component, ChangeDetectionStrategy, DestroyRef, inject, input, OnInit, signal, computed } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AccountService } from '../../services/account.service';
import { MeResponse } from '../../models/account-api.models';
import { SessionTokens } from '../../../../core/services/login/session-tokens.service';
import { FormsModule } from '@angular/forms';
import { WorkspaceService } from '../../../../shared/workspace/data-access/workspace.service';
import { AccountScreenContext } from '../../../../shared/workspace/models/account-screen-context';
import { AuthService } from '../../../../core/services/login/platform-admin-session';
import { IconComponent } from '../../../../shared/components/platform-admin/ui.components';
@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-profile-page',
  standalone: true,
  imports: [NgageNav, NgageButton, NgageInput, FormsModule, IconComponent],
  templateUrl: './profile.html',
  styleUrl: './profile.css',
})
export class ProfilePage implements OnInit {
  context = input.required<AccountScreenContext>();
  s = inject(WorkspaceService);
  auth = inject(AuthService);
  private readonly account = inject(AccountService);
  private readonly tokens = inject(SessionTokens);
  private readonly destroyRef = inject(DestroyRef);
  readonly me = signal<MeResponse | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal('');
  readonly permissionRows = computed(() => {
    const groups = new Map<string, Set<string>>();
    for (const code of this.me()?.permissions || []) {
      const split = code.lastIndexOf('.');
      const workspace = split > 0 ? code.slice(0, split) : code;
      const action = split > 0 ? code.slice(split + 1) : 'Granted';
      if (!groups.has(workspace)) groups.set(workspace, new Set());
      groups.get(workspace)!.add(action);
    }
    return [...groups].map(([workspace, actions]) => ({ workspace, actions: [...actions].join(' · ') }));
  });
  ngOnInit() { this.loadProfile(); }
  loadProfile() {
    if (this.loading()) return;
    this.loading.set(true);
    this.loadError.set('');
    this.me.set(null);
    const token = this.tokens.accessToken();
    if (!token) {
      this.loading.set(false);
      this.loadError.set('Your session has ended. Please sign in again.');
      return;
    }
    this.account.getMe(token).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: profile => { this.me.set(profile); this.loading.set(false); },
      error: () => { this.loadError.set('Unable to load your roles and permissions. Please try again.'); this.loading.set(false); },
    });
  }
  get c() {
    return this.context();
  }
}
