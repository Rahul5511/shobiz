import { InjectionToken } from '@angular/core';
import type { WorkspaceService } from '../data-access/workspace.service';

/** Optional command bridge lets a role compose existing domains without changing their renderer. */
export interface WorkspaceCommandHandler {
  save(workspace: WorkspaceService): void;
}
export const WORKSPACE_COMMAND_HANDLER = new InjectionToken<WorkspaceCommandHandler>(
  'WORKSPACE_COMMAND_HANDLER',
);
