export type Decision = 'Approved' | 'Rejected' | 'On Hold' | 'Pending';
export interface ScopedCommand {
  eventId: string;
  cityIds: string[];
  expectedVersion: number;
}
export interface ManagerAssignment extends ScopedCommand {
  coverage: 'event' | 'cities';
  managerIds: string[];
  managerRole: 'AG Manager';
  remarks: string;
}
export interface RegistrationDecision extends ScopedCommand {
  registrationId: string;
  authority: 'Record client decision';
  decision: Decision;
  approver: string;
  evidence: string;
  remarks: string;
}
export interface SampleDecision extends ScopedCommand {
  sampleId: string;
  snapshotId: string;
  outcome: 'Approve' | 'Request changes' | 'Reject';
  rowDecision: string;
  remarks: string;
}
export interface RegistrationFieldRule {
  id: string;
  Field: string;
  Visible: boolean;
  Required: boolean;
  Order: number;
}
export interface EventRegistrationConfiguration extends ScopedCommand {
  clientId: string;
  rules: RegistrationFieldRule[];
  override: boolean;
  status: 'Draft' | 'Published' | 'Closed';
  opens: string;
  closes: string;
  consent: string;
  path: string;
}
