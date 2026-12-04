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
    expect(editor.cities[2].country).toBe('');
    editor.removeCity(2);
    expect(editor.cities).toHaveLength(2);
    await fixture.whenStable();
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
});
