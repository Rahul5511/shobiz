import { effect, inject, Injectable, signal } from '@angular/core';
import { AuthSession } from '../../../core/services/login/auth-session.service';
import { PublishedPreview } from '../models/registration-preview.models';

/** In-memory public form preview. Production publication/submission requires the event API. */
@Injectable({ providedIn: 'root' })
export class RegistrationPreviewService {
  private readonly session = inject(AuthSession);
  private readonly entries = signal<Readonly<Record<string, PublishedPreview>>>({});
  constructor() {
    let identity = '';
    effect(() => {
      const user = this.session.user();
      const next = JSON.stringify([user?.id, user?.roles, user?.agHeadScope]);
      if (identity && next !== identity) this.entries.set({});
      identity = next;
    });
  }
  publish(preview: PublishedPreview): void {
    this.entries.update((entries) => ({
      ...entries,
      [preview.config.eventId]: structuredClone(preview),
    }));
  }
  find(path: string): PublishedPreview | undefined {
    const preview = Object.values(this.entries()).find((entry) => entry.config.path === path);
    return preview ? structuredClone(preview) : undefined;
  }
}
