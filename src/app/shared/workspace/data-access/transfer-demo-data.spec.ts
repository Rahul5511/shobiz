import { addTransferDemoData, addUserHandoverDemoData } from './transfer-demo-data';

describe('Transfer demo portfolio', () => {
  it('adds linked events and qualified recipients once, preserving subsequent transfers', () => {
    const rows: any = {
      Admin: [{ id: 'Admin-1', values: ['Asha Rao', 'asha@example.com', '', '', 'Active'] }],
      Events: [],
      Assignment: [],
    };
    const configs = {};
    expect(addTransferDemoData(rows, configs)).toBe(true);
    expect(rows.Events).toHaveLength(3);
    expect(rows.Assignment).toHaveLength(3);
    expect(rows.Admin).toHaveLength(3);
    for (const assignment of rows.Assignment) {
      expect(rows.Events.some((event: any) => event.values[0] === assignment.details.Event)).toBe(
        true,
      );
      expect(assignment.details['Manager role']).toBe('Account Manager');
    }
    rows.Assignment[0].details.Managers = ['Rohan Mehta'];
    expect(addTransferDemoData(rows, configs)).toBe(false);
    expect(rows.Assignment[0].details.Managers).toEqual(['Rohan Mehta']);
    expect(rows.Events).toHaveLength(3);
  });

  it('leaves other accounts and disabled demo users unchanged', () => {
    for (const status of ['Active', 'Disabled']) {
      const rows: any = {
        Admin: [
          {
            id: 'Admin-1',
            values: [
              'User',
              status === 'Active' ? 'other@example.com' : 'asha@example.com',
              '',
              '',
              status,
            ],
          },
        ],
        Events: [],
        Assignment: [],
      };
      expect(addTransferDemoData(rows, {})).toBe(false);
      expect(rows.Events).toEqual([]);
    }
  });
});

describe('Added-user handover demo data', () => {
  const demoRows = () => ({
    Admin: [{ id: 'Admin-1', values: ['Asha Rao', 'asha@example.com', '', '', 'Active'] }] as any[],
  });

  it('adds three directly linked users to an already saved transfer portfolio', () => {
    const rows = demoRows();
    const configs = { transferPortfolioDemoV1: true };
    expect(addUserHandoverDemoData(rows, configs)).toBe(true);
    const added = rows.Admin.filter((row) => row.addedBy === 'asha@example.com');
    expect(added).toHaveLength(3);
    expect(added.map((row) => row.values[0])).toEqual(['Maya Desai', 'Kabir Shah', 'Tara Iyer']);
    expect(new Set(added.map((row) => row.id)).size).toBe(3);
  });

  it('does not duplicate users or reset attribution after a handover', () => {
    const rows = demoRows();
    const configs = {};
    addUserHandoverDemoData(rows, configs);
    rows.Admin[1].addedBy = 'neha-kapoor@example.com';
    expect(addUserHandoverDemoData(rows, configs)).toBe(false);
    expect(rows.Admin).toHaveLength(4);
    expect(rows.Admin[1].addedBy).toBe('neha-kapoor@example.com');
  });

  it('preserves an existing user with the same email and recorded attribution', () => {
    const rows = demoRows();
    rows.Admin.push({
      id: 'existing',
      values: ['Maya Desai', 'maya-desai@example.com'],
      addedBy: 'someone-else@example.com',
    });
    addUserHandoverDemoData(rows, {});
    expect(rows.Admin.filter((row) => row.values[1] === 'maya-desai@example.com')).toHaveLength(1);
    expect(rows.Admin[1].addedBy).toBe('someone-else@example.com');
  });

  it('does not add users to unrelated or disabled accounts', () => {
    for (const [email, status] of [
      ['other@example.com', 'Active'],
      ['asha@example.com', 'Disabled'],
    ]) {
      const rows = demoRows();
      rows.Admin[0].values[1] = email;
      rows.Admin[0].values[4] = status;
      expect(addUserHandoverDemoData(rows, {})).toBe(false);
      expect(rows.Admin).toHaveLength(1);
    }
  });
});
