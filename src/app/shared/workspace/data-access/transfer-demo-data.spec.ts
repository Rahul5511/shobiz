import { addTransferDemoData } from './transfer-demo-data';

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
