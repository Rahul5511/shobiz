import { TestBed } from '@angular/core/testing';
import { formatPortalTimestamp } from './portal-date-time';
import { PortalDateTimePipe } from '../pipes/portal-date-time.pipe';
import { DataTableComponent } from '../components/platform-admin/ui.components';

describe('Portal timestamps', () => {
  it('formats UTC and offset timestamps as readable IST with seconds', () => {
    const expected = 'Dec 5, 2026, 2:35:33 PM IST';
    expect(formatPortalTimestamp('2026-12-05T09:05:33.018Z')).toBe(expected);
    expect(formatPortalTimestamp('2026-12-05T14:35:33.018+05:30')).toBe(expected);
    expect(new PortalDateTimePipe().transform('2026-12-05T09:05:33.018Z')).toBe(expected);
    expect(formatPortalTimestamp(new Date('2026-12-05T09:05:33.018Z'))).toBe(expected);
  });
  it('handles date rollover, midnight and noon without relying on the host timezone', () => {
    expect(formatPortalTimestamp('2026-12-05T20:00:00Z')).toBe('Dec 6, 2026, 1:30:00 AM IST');
    expect(formatPortalTimestamp('2026-12-05T18:30:00Z')).toBe('Dec 6, 2026, 12:00:00 AM IST');
    expect(formatPortalTimestamp('2026-12-05T06:30:00Z')).toBe('Dec 5, 2026, 12:00:00 PM IST');
  });
  it('preserves calendar dates, timezone-less values and non-date text', () => {
    for (const value of [
      '2026-12-05',
      '2026-12-05T09:05:33',
      'Not recorded',
      '2026-13-05T09:05:33Z',
    ]) {
      expect(formatPortalTimestamp(value)).toBe(value);
    }
    expect(formatPortalTimestamp(null)).toBe('');
    expect(formatPortalTimestamp(undefined)).toBe('');
    expect(formatPortalTimestamp(new Date('invalid'))).toBe('');
  });
  it('renders activity timestamps without modifying history data or other cell types', () => {
    const fixture = TestBed.createComponent(DataTableComponent);
    const data = [
      ['Created', 'Admin', '2026-12-05T09:05:33.018Z'],
      [true, false, 0],
    ];
    fixture.componentRef.setInput('headers', ['Action', 'User', 'Date']);
    fixture.componentRef.setInput('data', data);
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Dec 5, 2026, 2:35:33 PM IST');
    expect(text).toContain('Yes');
    expect(text).toContain('No');
    expect(text).toContain('0');
    expect(data[0][2]).toBe('2026-12-05T09:05:33.018Z');
    fixture.destroy();
  });
});
