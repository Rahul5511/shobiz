import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { NgModel } from '@angular/forms';
import { EventFieldsComponent } from './event-fields';
import { WorkspaceService } from '../../data-access/workspace.service';
import { blankCity } from '../../data-access/event-form';

describe('Event city and people editor', () => {
  const setup = (kind = 'eventcities') => {
    const service = {
      wizard: {
        values: {
          'Event Type': 'Multi City',
          'City details': [blankCity(), blankCity()],
          'Contact details': [],
          'Executive details': [],
          Client: 'Example',
        },
      },
      locationOptions: () => [],
      clientContacts: () => [{ name: 'Sam', email: 'sam@example.com' }],
      rows: { Contacts: [] },
      executiveOptions: [{ name: 'Alex Executive', email: 'alex@example.com' }],
      findExecutive: (value: string) =>
        value === 'alex@example.com'
          ? { name: 'Alex Executive', email: 'alex@example.com' }
          : undefined,
    };
    TestBed.configureTestingModule({
      providers: [{ provide: WorkspaceService, useValue: service }],
    });
    const fixture = TestBed.createComponent(EventFieldsComponent);
    fixture.componentRef.setInput('kind', kind);
    fixture.detectChanges();
    return { fixture, editor: fixture.componentInstance };
  };
  it('adds and removes independent cards while preserving the minimum', async () => {
    const { fixture, editor } = setup();
    expect(fixture.nativeElement.querySelectorAll('input[type=radio]:checked')).toHaveLength(0);
    editor.removeCity(0);
    expect(editor.cities).toHaveLength(2);
    editor.addCity();
    editor.cities[0].country = 'India';
    expect(editor.cities[2].country).toBe('India');
    editor.removeCity(2);
    expect(editor.cities).toHaveLength(2);
    await fixture.whenStable();
  });
  it('adds another city using the last city settings without copying its location or schedule', async () => {
    const { fixture, editor } = setup();
    Object.assign(editor.cities[0], { stage: 'Pitch', status: 'Upcoming' });
    Object.assign(editor.cities[1], {
      country: 'United Arab Emirates',
      state: 'Dubai',
      city: 'Dubai',
      stage: 'Planning',
      status: 'On Hold',
      dbRequired: 'No',
      responseRequired: 'Yes',
      checkInRequired: 'No',
      start: '2026-12-10',
      end: '2026-12-11',
      pax: 50,
      venue: 'Venue A',
    });
    const add = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.trim() === 'Add Another City')!;
    add.click();
    await fixture.whenStable();
    expect(editor.cities[2]).toEqual({
      ...blankCity(),
      country: 'India',
      stage: 'Planning',
      status: 'On Hold',
      dbRequired: 'No',
      responseRequired: 'Yes',
      checkInRequired: 'No',
    });
    expect(fixture.nativeElement.querySelectorAll('.event-card')).toHaveLength(3);
    editor.cities[2].status = 'Completed';
    expect(editor.cities[1].status).toBe('On Hold');
  });
  it('cascades locations for one card and offers city venue suggestions', () => {
    const { editor } = setup();
    Object.assign(editor.cities[0], { country: 'India', state: 'Tamil Nadu', city: 'Chennai' });
    Object.assign(editor.cities[1], { country: 'India', state: 'Delhi', city: 'New Delhi' });
    expect(editor.venues(editor.cities[0])).toContain('Chennai Trade Centre');
    editor.locationChanged(editor.cities[0], 'country', 'United Arab Emirates');
    expect(editor.cities[0].city).toBe('');
    expect(editor.cities[0].state).toBe('');
    expect(editor.cities[1].city).toBe('New Delhi');
  });
  it('keeps the preview selection bound to its city and accepts programmatic updates', async () => {
    const { fixture, editor } = setup();
    const inputs = fixture.nativeElement.querySelectorAll(
      '.ngage-radio-card input',
    ) as NodeListOf<HTMLInputElement>;
    inputs[0].click();
    await fixture.whenStable();
    expect(editor.cities[0].dbRequired).toBe('Yes');
    inputs[1].click();
    await fixture.whenStable();
    expect(editor.cities[0].dbRequired).toBe('No');
    expect(inputs[0].checked).toBe(false);
    expect(editor.cities[1].dbRequired).toBe('');
    const control = fixture.debugElement
      .query(By.css('.ngage-radio-card input'))
      .injector.get(NgModel);
    control.control.setValue('Yes');
    await fixture.whenStable();
    expect(inputs[0].checked).toBe(true);
    expect(inputs[1].checked).toBe(false);
  });
  it('adds contacts with separate portal decisions and can select an existing contact', () => {
    const { editor } = setup('eventpeople');
    editor.addPerson();
    editor.addPerson();
    editor.selectContact(0, 'Sam');
    editor.people[0].portalAccess = 'Yes';
    expect(editor.people[0].email).toBe('sam@example.com');
    expect(editor.people[1].portalAccess).toBe('');
  });
  it('fills an executive suggestion and allows a new executive to be entered', async () => {
    const { fixture, editor } = setup('eventexecutives');
    (fixture.nativeElement.querySelector('button') as HTMLButtonElement).click();
    await fixture.whenStable();
    const name = fixture.nativeElement.querySelector(
      'input[list="event-executive-options"]',
    ) as HTMLInputElement;
    name.value = 'alex@example.com';
    name.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
    expect(editor.people[0].name).toBe('Alex Executive');
    expect(editor.people[0].email).toBe('alex@example.com');
    expect(fixture.nativeElement.querySelector('input[type="email"]').value).toBe(
      'alex@example.com',
    );
    editor.addPerson();
    editor.executiveChanged(1, 'New Executive');
    expect(editor.people[1].name).toBe('New Executive');
    expect(editor.people[1].email).toBe('');
  });
});
