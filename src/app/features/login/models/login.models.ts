export interface ForgotPasswordRequest {
  readonly email: string;
}

/** TokenResponse from postman.json. */
export interface LoginTokenResponse {
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly tokenType: string;
  /** Access token lifetime in seconds. */
  readonly expiresIn: number;
}
