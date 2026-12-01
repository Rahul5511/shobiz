/** Machine-readable API error body; HttpClient exposes this in HttpErrorResponse.error. */
export interface ApiError {
  readonly code?: string;
  readonly message?: string;
  readonly traceId?: string;
  readonly fields?: readonly FieldIssue[];
}

export interface FieldIssue {
  readonly field?: string;
  readonly message?: string;
}
