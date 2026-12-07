/** Display timestamps consistently across the portal; keep stored values and calendar dates intact. */
const portalDateTime = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
  hour12: true,
});

export function formatPortalTimestamp(value: string | Date | null | undefined): string {
  if (value == null || value === '') return '';
  // Only convert timestamps with an explicit offset. Date-only and timezone-less values
  // must not acquire an invented time or depend on the browser's timezone.
  if (
    typeof value === 'string' &&
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)
  )
    return value;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return typeof value === 'string' ? value : '';
  return portalDateTime.format(date).replace(/\s+/g, ' ') + ' IST';
}
