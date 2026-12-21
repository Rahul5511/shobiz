import { NgageButton } from '../../../design-system/index';
import { Component, ChangeDetectionStrategy, inject } from '@angular/core';

import { WorkspaceService } from '../../data-access/workspace.service';
import {
  IconComponent,
  DataTableComponent,
} from '../../../components/platform-admin/ui.components';

@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-workspace-record-review',
  standalone: true,
  imports: [NgageButton, IconComponent, DataTableComponent],
  templateUrl: './record-review.html',
  styleUrl: './record-review.css',
})
export class RecordReviewComponent {
  s = inject(WorkspaceService);
  keys = Object.keys;
  Object = Object;
  isArray = Array.isArray;
  registrationRuleRows(
    rules: { Field: string; Visible: boolean; Required: boolean; Order: number }[],
  ): unknown[][] {
    return rules.map((rule) => [rule.Field, rule.Visible, rule.Required, rule.Order]);
  }
  get executiveRows(): string[][] {
    const values = this.s.reviewValues;
    const entries: unknown = values['Executive details'] ?? values['Event Executives'] ?? [];
    if (!Array.isArray(entries)) return [];
    return entries
      .filter((person) => person != null)
      .map((person: unknown) => {
        if (typeof person === 'string') return [person || 'Not provided', 'Not provided'];
        const record = person as Record<string, unknown>;
        return [
          String(record['name'] ?? record['Name'] ?? '') || 'Not provided',
          String(record['email'] ?? record['Email'] ?? '') || 'Not provided',
        ];
      });
  }
}
