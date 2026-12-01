export interface RefreshRequest {
  readonly refreshToken: string;
}

export interface LogoutRequest {
  readonly refreshToken: string;
}

export interface OtpRequest {
  /** International phone format, e.g. +919876543210. */
  readonly phone: string;
}

export interface OtpVerifyRequest {
  readonly challengeId: string;
  readonly code: string;
}

export interface ChallengeIdResponse {
  readonly challengeId?: string;
}

export interface ActivationRequest {
  readonly challengeId: string;
  readonly code: string;
  /** 12 to 128 characters. */
  readonly password: string;
}

export interface ExchangeRequest {
  readonly code: string;
}

export interface ResetPasswordRequest {
  readonly email: string;
  readonly code: string;
  /** 12 to 128 characters. */
  readonly newPassword: string;
}
