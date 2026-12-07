import { PERMISSION_FEATURES } from './feature-permissions';

export type ModuleScope = 'All' | 'Assigned' | 'Own';
export const moduleScopeRank: Record<ModuleScope, number> = { Own: 0, Assigned: 1, All: 2 };
export type RoleModuleScopes = Record<string, ModuleScope>;
export const ROLE_SCOPE_MODULES = [
  ...new Set(PERMISSION_FEATURES.map((feature) => feature.module)),
];
export const FIXED_FEATURE_SCOPES = [
  { feature: 'Calling work (own records)', scope: 'Own' },
  { feature: 'Master Database', scope: 'All' },
  { feature: 'Suppression and flag overrides', scope: 'All' },
] as const;

export function normalizeRoleScopes(
  value: unknown,
  fallback: ModuleScope = 'Assigned',
): RoleModuleScopes {
  const source = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  return Object.fromEntries(
    ROLE_SCOPE_MODULES.map((module) => [
      module,
      source[module] === 'All' || source[module] === 'Assigned' || source[module] === 'Own'
        ? source[module]
        : fallback,
    ]),
  ) as RoleModuleScopes;
}

export function validRoleScopes(value: unknown): value is RoleModuleScopes {
  if (!value || typeof value !== 'object') return false;
  const scopes = value as Record<string, unknown>;
  return ROLE_SCOPE_MODULES.every(
    (module) =>
      scopes[module] === 'All' || scopes[module] === 'Assigned' || scopes[module] === 'Own',
  );
}

export function roleScopeSummary(value: unknown): string {
  const scopes = new Set(Object.values(normalizeRoleScopes(value)));
  return (['All', 'Assigned', 'Own'] as const).filter((scope) => scopes.has(scope)).join(' / ');
}

export function roleScopeRows(value: unknown): string[][] {
  return [
    ...Object.entries(normalizeRoleScopes(value)),
    ...FIXED_FEATURE_SCOPES.map(({ feature, scope }) => [feature, scope]),
  ];
}
