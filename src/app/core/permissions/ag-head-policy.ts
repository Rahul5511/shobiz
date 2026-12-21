import { PermissionLevel } from './feature-permissions';

/** Operation policy is separate from broad module grants. Server enforcement is required. */
export const AG_HEAD_ENTITIES = {
  Events: 'event-details',
  Assignment: 'ag-manager-assignments',
  DRF: 'drf-and-wishlist',
  Extraction: 'extraction-and-verification',
  Sample: 'samples',
  Lots: 'lots-and-handover',
  Assets: 'campaign-assets',
  Registration: 'registration-data',
  RegApproval: 'approvals-and-messages',
  Reports: 'reports-and-downloads',
  Alerts: 'notifications',
  CallingTracker: 'reports-and-downloads',
  AttendanceReport: 'reports-and-downloads',
  RegistrationForm: 'registration-form-configuration',
} as const;
export const AG_HEAD_FLOWS = {
  Requirements: 'client-requirements-log',
  Assignment: 'ag-manager-assignments',
  SampleFeedback: 'sample-feedback',
  Assets: 'campaign-assets',
  ResponseBrief: 'response-brief',
  RegApproval: 'approvals-and-messages',
  RegistrationForm: 'registration-form-configuration',
  Reports: 'reports-and-downloads',
} as const;
export interface AgHeadScope {
  readonly source: 'mock' | 'server';
  readonly clients: readonly string[];
  readonly events: readonly { id: string; cities: readonly string[] }[];
  readonly permissions: Readonly<Record<string, PermissionLevel>>;
  readonly summaryExport: boolean;
}
/** Explicit fixture portfolio. Never derive production scope from fixture assignments or browser data. */
export function mockAgHeadScope(): AgHeadScope {
  return {
    source: 'mock',
    clients: ['Clients-1'],
    events: [{ id: 'Events-1', cities: ['Cities-1'] }],
    permissions: {
      ...Object.fromEntries(Object.values(AG_HEAD_ENTITIES).map((id) => [id, 'V' as const])),
      ...Object.fromEntries(Object.values(AG_HEAD_FLOWS).map((id) => [id, 'M' as const])),
    },
    summaryExport: true,
  };
}
export function agHeadAllowed(scope: AgHeadScope | undefined, key: string, write = false): boolean {
  const registry: Readonly<Record<string, string>> = write ? AG_HEAD_FLOWS : AG_HEAD_ENTITIES;
  const feature = registry[key];
  return (
    !!feature &&
    (write
      ? scope?.permissions[feature] === 'M'
      : ['V', 'M'].includes(scope?.permissions[feature] || 'N'))
  );
}
