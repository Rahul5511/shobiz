import { WorkspaceComponent } from './platform-admin';

describe('Workspace validation navigation', () => {
  it('focuses the missing scope instead of the first completed dropdown', () => {
    const host = document.createElement('div');
    host.innerHTML = `<div data-invalid-field="Module scopes">
      <select required><option value="All">All</option></select>
      <select required aria-invalid="true"><option value="">Please select</option></select>
    </div>`;
    document.body.append(host);
    try {
      WorkspaceComponent.prototype.focusInvalidField.call({
        host: { nativeElement: host },
      } as unknown as WorkspaceComponent);
      expect(document.activeElement).toBe(host.querySelectorAll('select')[1]);
    } finally {
      host.remove();
    }
  });
});
