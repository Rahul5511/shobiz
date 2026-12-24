/** One-time sample portfolio for the existing Asha demo account. */
export function addTransferDemoData(rows: any, configs: any): boolean {
  if (configs.transferPortfolioDemoV1) return false;
  const source = rows.Admin?.find(
    (row: any) => row.id === 'Admin-1' && row.values[1] === 'asha@example.com',
  );
  if (!source || source.values[4] !== 'Active') return false;

  const portfolio = [
    ['leadership-summit', 'Northstar Leadership Summit 2027', 'Mumbai', '2027-02-12'],
    ['partner-connect', 'Northstar Partner Connect 2027', 'Bengaluru', '2027-03-05'],
    ['innovation-forum', 'Northstar Innovation Forum 2027', 'New Delhi', '2027-03-19'],
  ];
  for (const [key, name, city, date] of portfolio) {
    const eventId = 'transfer-demo-event-' + key;
    if (!rows.Events.some((row: any) => row.id === eventId)) {
      rows.Events.push({
        id: eventId,
        flow: 'Events',
        values: [name, 'Northstar Technologies', city, 'Confirmed', 'Upcoming'],
        details: {
          Client: 'Northstar Technologies',
          'Event Name': name,
          'Event code': 'DEMO-' + key.toUpperCase(),
          Stage: 'Confirmed',
          'Event Status': 'Upcoming',
          City: city,
          Country: 'India',
          'Event Start Date': date,
          'Event End Date': date,
          'Event Format': 'Physical',
          'Event Type': 'Single City',
          Pax: '150',
          Capacity: '200',
          Timezone: 'Asia/Kolkata',
        },
        history: [],
      });
    }
    const assignmentId = 'transfer-demo-assignment-' + key;
    if (!rows.Assignment.some((row: any) => row.id === assignmentId)) {
      rows.Assignment.push({
        id: assignmentId,
        flow: 'Assignment',
        values: [name, 'Account Manager', name, city, 'Assigned'],
        details: {
          Event: name,
          Client: 'Northstar Technologies',
          City: [city],
          'Manager role': 'Account Manager',
          Managers: [source.values[0]],
          'Assignment coverage': 'Selected cities',
        },
        history: [],
      });
    }
  }
  for (const [key, name] of [
    ['rohan-mehta', 'Rohan Mehta'],
    ['neha-kapoor', 'Neha Kapoor'],
  ]) {
    const email = key + '@example.com';
    if (rows.Admin.some((row: any) => row.values[1] === email)) continue;
    rows.Admin.push({
      id: 'transfer-demo-user-' + key,
      flow: 'Admin',
      values: [name, email, 'Account Manager', 'Assigned', 'Active'],
      details: { Name: name, Email: email, Roles: ['Account Manager'] },
      history: [],
    });
  }
  configs.transferPortfolioDemoV1 = true;
  return true;
}

/** Separate migration also covers portfolios saved before the added-user handover UI. */
export function addUserHandoverDemoData(rows: any, configs: any): boolean {
  if (configs.transferAddedUsersDemoV1) return false;
  const source = rows.Admin?.find(
    (row: any) => row.id === 'Admin-1' && row.values[1] === 'asha@example.com',
  );
  if (!source || source.values[4] !== 'Active') return false;

  for (const [key, name, role] of [
    ['maya-desai', 'Maya Desai', 'Event Executive'],
    ['kabir-shah', 'Kabir Shah', 'Telecaller'],
    ['tara-iyer', 'Tara Iyer', 'DB Manager'],
  ]) {
    const id = 'transfer-demo-added-user-' + key;
    const email = key + '@example.com';
    if (rows.Admin.some((row: any) => row.id === id || row.values[1] === email)) continue;
    rows.Admin.push({
      id,
      flow: 'Admin',
      values: [name, email, role, 'Assigned', 'Active'],
      details: { Name: name, Email: email, Roles: [role] },
      addedBy: source.values[1],
      history: [],
    });
  }
  configs.transferAddedUsersDemoV1 = true;
  return true;
}
