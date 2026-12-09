import { PERMISSION_FEATURES, PermissionLevel } from './feature-permissions';
import { moduleScopeRank, normalizeRoleScopes, RoleModuleScopes } from './role-scopes';

export const PII_MODULES = ['Database', 'Registrations', 'Response'] as const;
export type PiiModule = (typeof PII_MODULES)[number];
export type PiiAccess = Record<PiiModule, 'No PII' | 'With PII'>;
export interface RoleAccess {
  permissions: Record<string, PermissionLevel>;
  scopes: RoleModuleScopes;
  pii: PiiAccess;
  canAdd: string[];
}
export const accessRank: Record<PermissionLevel, number> = { N: 0, V: 1, M: 2 };
export const canonicalRole = (name: string): string =>
  name === 'Platform Admin' || name === 'PLATFORM_ADMIN'
    ? 'Super User'
    : name === 'CS Manager'
      ? 'Client Servicing Manager'
      : name;
export const hasPlatformAdmin = (roles: readonly string[]): boolean =>
  roles.some((role) => canonicalRole(role) === 'Super User');

export function normalizePii(value: unknown, full = false): PiiAccess {
  const source = (value || {}) as Record<string, unknown>;
  return Object.fromEntries(
    PII_MODULES.map((module) => [
      module,
      source[module] === 'With PII' || (full && source[module] === undefined)
        ? 'With PII'
        : 'No PII',
    ]),
  ) as PiiAccess;
}

/** Permission, scope and PII unions are independent of the order of assigned roles. */
export function combineRoleAccess(roles: RoleAccess[]): RoleAccess {
  const permissions = Object.fromEntries(
    PERMISSION_FEATURES.map((feature) => [feature.id, 'N']),
  ) as Record<string, PermissionLevel>;
  const scopes = normalizeRoleScopes({}, 'Own');
  const pii = normalizePii({});
  for (const role of roles) {
    for (const feature of PERMISSION_FEATURES) {
      const level = role.permissions[feature.id] || 'N';
      if (accessRank[level] > accessRank[permissions[feature.id]]) permissions[feature.id] = level;
    }
    for (const module of Object.keys(scopes))
      if (moduleScopeRank[role.scopes[module]] > moduleScopeRank[scopes[module]])
        scopes[module] = role.scopes[module];
    for (const module of PII_MODULES) if (role.pii[module] === 'With PII') pii[module] = 'With PII';
  }
  return { permissions, scopes, pii, canAdd: [...new Set(roles.flatMap((role) => role.canAdd))] };
}

// These labels identify personal contact fields in local record and report projections.
export function isPiiField(label: string): boolean {
  return (
    /^(name|first name|last name|full name|display name|attendee|contact|email|e-mail|mobile|phone|telephone|contact name|contact email|contact mobile|contact phone|personal address|contact address)$/i.test(
      label.trim(),
    ) || /^(email|mobile|phone|telephone)\s*\d*$/i.test(label.trim())
  );
}
export function maskPersonalDetails<T>(value: T): T {
  if (Array.isArray(value)) return value.map(maskPersonalDetails) as T;
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      isPiiField(key) && item ? 'Restricted' : maskPersonalDetails(item),
    ]),
  ) as T;
}

export function exceedsAccess(candidate: RoleAccess, owner: RoleAccess): boolean {
  return (
    PERMISSION_FEATURES.some(
      (feature) =>
        accessRank[candidate.permissions[feature.id] || 'N'] >
        accessRank[owner.permissions[feature.id] || 'N'],
    ) ||
    Object.keys(candidate.scopes).some(
      (module) => moduleScopeRank[candidate.scopes[module]] > moduleScopeRank[owner.scopes[module]],
    ) ||
    PII_MODULES.some(
      (module) => candidate.pii[module] === 'With PII' && owner.pii[module] !== 'With PII',
    )
  );
}

export const ENTITY_FEATURES: Record<string, string> = {
  Clients: 'clients',
  Contacts: 'clients',
  Events: 'event-details',
  Requirements: 'client-requirements-log',
  DRF: 'drf-and-wishlist',
  Wishlist: 'drf-and-wishlist',
  Extraction: 'extraction-and-verification',
  Sample: 'samples',
  SampleFeedback: 'sample-feedback',
  Lots: 'lots-and-handover',
  Returns: 'lots-and-handover',
  Response: 'campaigns-and-handover',
  Release: 'records-and-lots',
  Broadcast: 'broadcasts',
  Senders: 'sender-settings-and-connections',
  Assets: 'campaign-assets',
  AssetRemark: 'campaign-assets',
  Registration: 'registration-data',
  AudienceContacts: 'registration-data',
  RegistrationForm: 'event-details',
  RegApproval: 'approvals-and-messages',
  AttendanceCheckin: 'approvals-and-messages',
  Calling: 'calling-work-own-records',
  Updates: 'calling-work-own-records',
  CallingAssign: 'calling-management',
  Agents: 'calling-management',
  Assignment: 'calling-management',
  Reports: 'reports-and-downloads',
  CallingTracker: 'reports-and-downloads',
  AttendanceReport: 'reports-and-downloads',
  SessionAgenda: 'event-details',
};
export function entityPiiModule(entity: string): PiiModule | null {
  if (
    ['DRF', 'Wishlist', 'Extraction', 'Sample', 'SampleFeedback', 'Lots', 'Returns'].includes(
      entity,
    )
  )
    return 'Database';
  if (['Registration', 'AudienceContacts', 'RegApproval', 'AttendanceCheckin'].includes(entity))
    return 'Registrations';
  if (['Response', 'Release', 'Calling', 'Updates', 'CallingAssign', 'Broadcast'].includes(entity))
    return 'Response';
  return null;
}
