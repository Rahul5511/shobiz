import {
  combineRoleAccess,
  exceedsAccess,
  maskPersonalDetails,
  normalizePii,
  RoleAccess,
} from './role-access';
import { normalizeRoleScopes } from './role-scopes';

const role = (permissions = {}, all = false, pii = false): RoleAccess => ({
  permissions,
  scopes: normalizeRoleScopes({}, all ? 'All' : 'Assigned'),
  pii: normalizePii({}, pii),
  canAdd: [],
});
describe('Combined role access', () => {
  it('uses the highest feature permission, widest scope and any With PII regardless of role order', () => {
    const view = role({ clients: 'V', 'registration-data': 'M' });
    const manage = role({ clients: 'M' }, true, true);
    view.canAdd = ['Telecaller'];
    manage.canAdd = ['Telecaller', 'DB Manager'];
    const combined = combineRoleAccess([view, manage]);
    expect(combined.permissions['clients']).toBe('M');
    expect(combined.permissions['registration-data']).toBe('M');
    expect(combined.scopes['Events']).toBe('All');
    expect(combined.pii.Registrations).toBe('With PII');
    expect(combined.canAdd).toEqual(['Telecaller', 'DB Manager']);
    expect(combineRoleAccess([manage, view]).permissions).toEqual(combined.permissions);
    expect(combineRoleAccess([manage, view]).pii).toEqual(combined.pii);
  });
  it('defaults unknown/empty roles to no feature or personal access', () => {
    const combined = combineRoleAccess([]);
    expect(Object.values(combined.permissions).every((level) => level === 'N')).toBe(true);
    expect(Object.values(combined.pii).every((level) => level === 'No PII')).toBe(true);
  });
  it('masks nested personal fields without changing stored records or business fields', () => {
    const source = {
      name: 'Jane',
      email: 'jane@example.com',
      company: 'Acme',
      city: 'Pune',
      contacts: [{ Phone: '123', Name: 'Jane' }],
    };
    const masked = maskPersonalDetails(source);
    expect(masked.name).toBe('Restricted');
    expect(masked.email).toBe('Restricted');
    expect(masked.contacts[0].Phone).toBe('Restricted');
    expect(masked.company).toBe('Acme');
    expect(source.name).toBe('Jane');
  });
  it('detects escalation in permissions, scope or personal access', () => {
    const own = role({ clients: 'V' });
    expect(exceedsAccess(role({ clients: 'M' }), own)).toBe(true);
    expect(exceedsAccess(role({}, true), own)).toBe(true);
    expect(exceedsAccess(role({}, false, true), own)).toBe(true);
    expect(exceedsAccess(own, own)).toBe(false);
  });
});
