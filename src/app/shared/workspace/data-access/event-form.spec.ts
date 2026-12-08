import {
  blankCity,
  nextEventCity,
  eventCitiesError,
  eventRollup,
  loadEventCities,
} from './event-form';

describe('Event city rules', () => {
  it('starts a new city with no status selected', () => {
    expect(nextEventCity().status).toBe('');
  });
  const city = (name = 'Mumbai', state = 'Maharashtra') => ({
    ...blankCity(),
    country: 'India',
    state,
    city: name,
    stage: 'Confirmed',
    status: 'Upcoming',
    dbRequired: 'Yes',
    responseRequired: 'No',
    checkInRequired: 'No',
  });
  it('starts service requirements without a preselected answer', () => {
    expect([
      blankCity().dbRequired,
      blankCity().responseRequired,
      blankCity().checkInRequired,
    ]).toEqual(['', '', '']);
  });
  it('copies only the previous city settings and keeps new city entries independent', () => {
    const previous = {
      ...city(),
      country: 'United Arab Emirates',
      state: 'Dubai',
      city: 'Dubai',
      start: '2026-12-10',
      end: '2026-12-11',
      pax: 100,
      venue: 'Venue A',
    };
    const added = nextEventCity(previous);
    expect(added).toEqual({
      ...blankCity(),
      country: 'India',
      stage: 'Confirmed',
      status: 'Upcoming',
      dbRequired: 'Yes',
      responseRequired: 'No',
      checkInRequired: 'No',
    });
    added.stage = 'Pitch';
    added.dbRequired = 'No';
    expect(previous.stage).toBe('Confirmed');
    expect(previous.dbRequired).toBe('Yes');
    expect(nextEventCity(blankCity())).toEqual({ ...blankCity(), country: 'India' });
  });
  it('requires two distinct cities and independent required fields', () => {
    expect(eventCitiesError([city()], true)).toContain('at least two');
    expect(eventCitiesError([city(), city()], true)).toContain('already added');
    expect(
      eventCitiesError([city(), { ...city('Chennai', 'Tamil Nadu'), stage: '' }], true),
    ).toContain('Stage');
    expect(eventCitiesError([city(), city('Chennai', 'Tamil Nadu')], true)).toBe('');
    expect(eventCitiesError([{ ...city(), dbRequired: '' }], false)).toContain('Yes or No');
  });
  it('derives mixed status, schedule range and total Pax from cities', () => {
    expect(
      eventRollup([
        { ...city(), start: '2026-12-10', end: '2026-12-11', pax: 40 },
        {
          ...city('Chennai', 'Tamil Nadu'),
          start: '2026-12-02',
          end: '2026-12-03',
          pax: 70,
          stage: 'Planning',
          status: 'Completed',
        },
      ]),
    ).toEqual({
      City: ['Mumbai', 'Chennai'],
      Stage: 'Multiple',
      'Event Status': 'Mixed',
      'Event Start Date': '2026-12-02',
      'Event End Date': '2026-12-11',
      Pax: 110,
    });
  });
  it('does not replace a new city blank schedule with parent derived values', () => {
    const cities = loadEventCities({
      'City details': [city()],
      'Event Start Date': '2026-12-02',
      'Event End Date': '2026-12-10',
    });
    expect(cities[0].start).toBe('');
    expect(cities[0].end).toBe('');
  });
  it('loads legacy fields into cities without changing the original record', () => {
    const details = {
      City: ['Mumbai', 'Pune'],
      Country: 'India',
      State: 'Maharashtra',
      Stage: 'Planning',
      'Event Status': 'Upcoming',
      Pax: 50,
    };
    const cities = loadEventCities(details);
    expect(cities.map((city) => city.country)).toEqual(['India', 'India']);
    expect(cities[0].stage).toBe('Planning');
    expect(details).not.toHaveProperty('City details');
  });
  it('rejects negative/fractional Pax and dates in reverse order', () => {
    expect(eventCitiesError([{ ...city(), pax: -1 }], false)).toContain('Pax');
    expect(eventCitiesError([{ ...city(), pax: 1.5 }], false)).toContain('Pax');
    expect(
      eventCitiesError([{ ...city(), start: '2026-12-10', end: '2026-12-02' }], false),
    ).toContain('end date');
  });
});
