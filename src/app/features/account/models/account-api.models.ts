export interface ChangePasswordRequest {
  readonly currentPassword: string;
  /** 12 to 128 characters, different from the current password. */
  readonly newPassword: string;
}

/** Response properties are optional because the OpenAPI schema declares no required fields. */
export interface MeResponse {
  readonly id?: string;
  readonly email?: string;
  readonly name?: string | null;
  readonly phone?: string | null;
  readonly phoneVerified?: boolean;
  readonly status?: 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'LOCKED' | 'DISABLED';
  readonly roles?: readonly string[];
  readonly permissions?: readonly string[];
}

export interface SessionView {
  readonly id?: string;
  readonly createdAt?: string;
  readonly lastUsedAt?: string;
  readonly ip?: string;
  readonly userAgent?: string;
  readonly device?: string | null;
  readonly lastIp?: string;
  readonly current?: boolean;
}

export interface PhoneVerificationRequest {
  readonly phone: string;
}

export interface ChallengeResponse {
  readonly challengeId?: string;
}

export interface VerifyChallengeRequest {
  readonly code: string;
}
