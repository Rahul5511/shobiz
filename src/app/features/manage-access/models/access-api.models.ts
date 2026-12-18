export type UserStatus = 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'LOCKED' | 'DISABLED';
export type RoleStatus = 'DRAFT' | 'ACTIVE';
export type RoleType = 'INTERNAL' | 'CLIENT';
export type ModuleScope = 'ALL' | 'ASSIGNED' | 'OWN';

export interface UserSearchParams {
  /** Email/name/phone query, 3 to 100 characters after trimming. */
  readonly q?: string;
  readonly status?: UserStatus;
  readonly platformRoleId?: string;
  /** Zero-based, default 0. */
  readonly page?: number;
  /** 1 to 100, default 20. */
  readonly size?: number;
}

export interface CreateUserRequest {
  readonly email: string;
  readonly name: string;
  /** Client reference; omitted or empty on update clears the assignment. */
  readonly clientId?: string;
  readonly eventIds?: readonly number[];
  readonly cityIds?: readonly number[];
  readonly roleIds: readonly string[];
}

export interface UpdateUserRequest {
  readonly name: string;
  /** Omit to preserve; [] clears the event/city assignments. */
  readonly eventIds?: readonly number[];
  readonly cityIds?: readonly number[];
  /** Client reference; omitted or empty on update clears the assignment. */
  readonly clientId?: string;
  /** Replaces the platform roles; PLATFORM_ADMIN remains unchanged. */
  readonly roleIds: readonly string[];
}

export interface ChangeUserStatusRequest {
  readonly status: 'SUSPENDED' | 'ACTIVE';
}

/** Response properties are optional as declared by the OpenAPI schema. */
export interface PlatformRoleView {
  readonly id?: string;
  readonly code?: string;
  readonly name?: string;
}

export interface CreatedUserResponse {
  readonly userId?: string;
  readonly status?: UserStatus;
  readonly roles?: readonly PlatformRoleView[];
}

/** OpenAPI schema Item, named explicitly here to distinguish it from other lists. */
export interface UserSearchItem {
  readonly id?: string;
  readonly email?: string;
  readonly name?: string | null;
  readonly status?: UserStatus;
  readonly emailVerified?: boolean;
  readonly phoneVerified?: boolean;
  readonly locked?: boolean;
  readonly lockedUntil?: string | null;
  readonly addedById?: string;
  readonly addedByName?: string | null;
  readonly roles?: readonly PlatformRoleView[];
  readonly clientId?: string | null;
}

export interface UserSecurityResponse extends UserSearchItem {
  readonly platformAdmin?: boolean;
  readonly eventIds?: readonly number[];
  readonly cityIds?: readonly number[];
}

export interface UserSearchResponse {
  readonly items?: readonly UserSearchItem[];
  readonly page?: number;
  readonly size?: number;
  readonly totalElements?: number;
  readonly totalPages?: number;
}

export interface UpdateRoleRequest {
  readonly name: string;
  readonly description?: string;
  /** Replaces the current permission set. */
  readonly permissions: readonly string[];
  /** DRAFT roles cannot be given to users. */
  readonly status?: RoleStatus;
  readonly type?: RoleType;
  /** Record scope keyed by module code. */
  readonly moduleScopes?: Readonly<Record<string, ModuleScope>>;
  /** IDs of roles a holder may give to users. */
  readonly canAdd?: readonly string[];
}

export interface CreateRoleRequest extends UpdateRoleRequest {
  /** Unique, immutable role code. */
  readonly code: string;
}

export interface RoleSearchParams {
  readonly search?: string;
  readonly keyword?: string;
  readonly status?: RoleStatus;
  /** Zero-based, default 0. */
  readonly page?: number;
  /** 1 to 100, default 20. */
  readonly size?: number;
}

export interface RoleSearchResponse {
  readonly items?: readonly RoleView[];
  readonly page?: number;
  readonly size?: number;
  readonly totalElements?: number;
  readonly totalPages?: number;
}

export interface RoleView {
  readonly locked?: boolean;
  readonly featureScopes?: Readonly<Record<string, ModuleScope>>;
  readonly id?: string;
  readonly code?: string;
  readonly name?: string;
  readonly description?: string | null;
  readonly permissions?: readonly string[];
  readonly status?: RoleStatus;
  readonly type?: RoleType;
  readonly moduleScopes?: Readonly<Record<string, ModuleScope>>;
  readonly canAdd?: readonly string[];
}

export interface ModuleView {
  readonly code?: string;
  readonly name?: string;
  readonly description?: string;
}

export interface PermissionView {
  readonly featureName?: string | null;
  readonly helpText?: string | null;
  readonly code?: string;
  readonly description?: string;
  readonly module?: ModuleView;
}
