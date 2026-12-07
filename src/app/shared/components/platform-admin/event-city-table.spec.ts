import { TestBed } from '@angular/core/testing';
import { RecordCardComponent } from './ui.components';
describe('Expanded event city details', () => {
  it('expands immediately under its event and emits a city-specific DRF link', async () => {
    const fixture = TestBed.createComponent(RecordCardComponent);
    const row = {
      id: 'multi',
      values: ['Roadshow', 'Client', 'Mumbai, Pune', 'Confirmed', 'Upcoming'],
      details: { 'Event Type': 'Multi City' },
      cities: ['Mumbai', 'Pune'],
      cityDetails: [
        {
          city: 'Mumbai',
          clientContact: 'Meera Rao',
          sheetId: 'DRF-MUM-01',
          dbRequired: 'Yes',
          stage: 'Confirmed',
          status: 'Upcoming',
          start: '2026-12-01',
          end: '2026-12-02',
          pax: 40,
          venue: 'Mumbai Hall',
        },
        {
          city: 'Pune',
          clientContact: 'Meera Rao',
          sheetId: 'DRF-PUN-01',
          dbRequired: 'Yes',
          stage: 'Planning',
          status: 'Upcoming',
          start: '2026-12-04',
          end: '2026-12-05',
          pax: 70,
          venue: 'Pune Hall',
        },
      ],
    };
    fixture.componentRef.setInput('columns', ['Event', 'Client', 'City', 'Stage', 'Status']);
    fixture.componentRef.setInput('records', [row]);
    fixture.componentRef.setInput('event', true);
    fixture.detectChanges();
    const button = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.trim() === '+1 city')!;
    button.click();
    await fixture.whenStable();
    const expanded = fixture.nativeElement.querySelector('.event-city-row');
    expect(expanded.textContent).toContain('Pune Hall');
    expect(expanded.textContent).toContain('Mumbai Hall');
    const headers = Array.from(
      expanded.querySelectorAll('th') as NodeListOf<HTMLTableCellElement>,
    ).map((cell) => cell.textContent?.trim());
    expect(headers).toContain('Client Contact');
    expect(headers).toContain('Sheet ID');
    const cityRows = (expanded.querySelector('table') as HTMLTableElement).tBodies[0].rows;
    expect(cityRows[0].cells[headers.indexOf('Client Contact')].textContent?.trim()).toBe(
      'Meera Rao',
    );
    expect(cityRows[0].cells[headers.indexOf('Sheet ID')].textContent?.trim()).toBe('DRF-MUM-01');
    expect(cityRows[1].cells[headers.indexOf('Sheet ID')].textContent?.trim()).toBe('DRF-PUN-01');
    expect(expanded.previousElementSibling.textContent).toContain('Roadshow');
    expect(fixture.nativeElement.querySelector('th.event-action-cell')).toBeTruthy();
    const emitted = vi.spyOn(fixture.componentInstance.link, 'emit');
    const link = Array.from(
      expanded.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.includes('View DRF - Pune'))!;
    link.click();
    expect(emitted).toHaveBeenCalledWith({ row, column: 'DRF', city: 'Pune' });
  });
  it('shows the first city and uses the additional-city count with correct grammar', async () => {
    const fixture = TestBed.createComponent(RecordCardComponent);
    fixture.componentRef.setInput('columns', ['Event', 'Client', 'City', 'Stage', 'Status']);
    fixture.componentRef.setInput('records', [
      {
        id: 'three',
        values: ['Roadshow', 'Client', '3 cities', 'Multiple', 'Upcoming'],
        cities: ['Mumbai', 'Pune', 'Delhi'],
        cityDetails: [],
      },
      {
        id: 'single',
        values: ['Forum', 'Client', 'Chennai', 'Confirmed', 'Upcoming'],
        cities: ['Chennai'],
        cityDetails: [],
      },
    ]);
    fixture.componentRef.setInput('event', true);
    await fixture.whenStable();
    const rows = fixture.nativeElement.querySelectorAll(
      'tbody > tr',
    ) as NodeListOf<HTMLTableRowElement>;
    const multi = Array.from(rows).find((row) => row.cells[0].textContent?.includes('Roadshow'))!;
    const single = Array.from(rows).find((row) => row.cells[0].textContent?.includes('Forum'))!;
    expect(multi.cells[2].textContent).toContain('Mumbai');
    expect(multi.cells[2].querySelector('button')?.textContent?.trim()).toBe('+2 cities');
    expect(single.cells[2].textContent?.trim()).toBe('Chennai');
    expect(single.cells[2].querySelector('button')).toBeNull();
    expect(multi.cells[3].textContent?.trim()).toBe('Multiple');
  });
});
