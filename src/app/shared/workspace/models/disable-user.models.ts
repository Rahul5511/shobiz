/** Explicit modal selection; unchecked work is queued for later reassignment. */
export interface DisableUserHandover {
  receiverId: string;
  assignmentIds: string[];
  transferAddedUsers: boolean;
  reason: string;
}
