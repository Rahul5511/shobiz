import { EventCity, EventPerson } from '../models/event-form.models';

export const blankCity = (): EventCity => ({
  country: '',
  state: '',
  city: '',
  stage: '',
  status: '',
  start: '',
  end: '',
  pax: '',
  venue: '',
  dbRequired: '',
  responseRequired: '',
  checkInRequired: '',
});

export const nextEventCity = (previous?: EventCity): EventCity => ({
  ...blankCity(),
  country: 'India',
  stage: previous?.stage ?? '',
  status: previous?.status ?? 'Upcoming',
  dbRequired: previous?.dbRequired ?? '',
  responseRequired: previous?.responseRequired ?? '',
  checkInRequired: previous?.checkInRequired ?? '',
});
export const blankPerson = (): EventPerson => ({
  name: '',
  designation: '',
  email: '',
  phone1: '',
  phone2: '',
  portalAccess: '',
  extra: [],
});

// Compatibility is confined to loading legacy records; newly saved cities are independent.
export function loadEventCities(details: Record<string, any>): EventCity[] {
  const saved = details['City details'];
  if (Array.isArray(saved) && saved.length)
    return saved.map((city) => ({
      ...blankCity(),
      ...city,
      country: city.country ?? details['Country'] ?? '',
      state: city.state ?? details['State'] ?? '',
      dbRequired: city.dbRequired ?? details['DB Required'] ?? '',
      responseRequired: city.responseRequired ?? details['Response Required'] ?? '',
      checkInRequired: city.checkInRequired ?? details['Onsite Check-in Required'] ?? '',
      stage: Object.hasOwn(city, 'country') ? city.stage : city.stage || details['Stage'] || '',
      status: Object.hasOwn(city, 'country')
        ? city.status
        : city.status || details['Event Status'] || '',
      start: Object.hasOwn(city, 'country')
        ? city.start
        : city.start || details['Event Start Date'] || '',
      end: Object.hasOwn(city, 'country') ? city.end : city.end || details['Event End Date'] || '',
    }));
  return [details['City'] || details['Cities']]
    .flat()
    .filter(Boolean)
    .map((city) => ({
      ...blankCity(),
      city,
      country: details['Country'] || '',
      state: details['State'] || '',
      stage: details['Stage'] || '',
      status: details['Event Status'] || '',
      start: details['Event Start Date'] || '',
      end: details['Event End Date'] || '',
      pax: details['Pax'] ?? '',
      venue: details['Venue'] || '',
      dbRequired: details['DB Required'] || '',
      responseRequired: details['Response Required'] || '',
      checkInRequired: details['Onsite Check-in Required'] || '',
    }));
}

export function eventRollup(cities: EventCity[]) {
  const common = (key: 'stage' | 'status') => {
    const values = [...new Set(cities.map((city) => city[key]).filter(Boolean))];
    return values.length > 1 ? (key === 'stage' ? 'Multiple' : 'Mixed') : values[0] || '';
  };
  return {
    City: cities.map((city) => city.city),
    Stage: common('stage'),
    'Event Status': common('status'),
    'Event Start Date':
      cities
        .map((city) => city.start)
        .filter(Boolean)
        .sort()[0] || '',
    'Event End Date':
      cities
        .map((city) => city.end)
        .filter(Boolean)
        .sort()
        .at(-1) || '',
    Pax: cities.every((city) => city.pax === '')
      ? ''
      : cities.reduce((sum, city) => sum + Number(city.pax || 0), 0),
  };
}

export function eventCitiesError(cities: EventCity[], multi: boolean): string {
  if (multi ? cities.length < 2 : cities.length !== 1)
    return multi
      ? 'Add at least two cities for a Multi City event.'
      : 'Single City events require one city.';
  const seen = new Set<string>();
  for (const [index, city] of cities.entries()) {
    const prefix = `City ${index + 1}: `;
    if (!city.country || !city.state || !city.city || !city.stage || !city.status)
      return prefix + 'choose Country, State, City, Stage and Status.';
    const identity = [city.country, city.state, city.city].join('|');
    if (seen.has(identity)) return prefix + 'choose a different city; this city is already added.';
    seen.add(identity);
    if (city.start && city.end && city.start > city.end)
      return prefix + 'end date must be on or after start date.';
    if (
      city.pax !== '' &&
      (!Number.isFinite(Number(city.pax)) ||
        Number(city.pax) < 0 ||
        !Number.isInteger(Number(city.pax)))
    )
      return prefix + 'Pax must be a whole number of zero or more.';
    if (
      [city.dbRequired, city.responseRequired, city.checkInRequired].some(
        (value) => !['Yes', 'No'].includes(value),
      )
    )
      return prefix + 'choose Yes or No for each service requirement.';
  }
  return '';
}
