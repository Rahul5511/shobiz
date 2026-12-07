import { Component, Input, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgageButton, NgageInput, NgageChoice } from '../../../design-system';
import { WorkspaceService } from '../../data-access/workspace.service';
import { nextEventCity, blankPerson } from '../../data-access/event-form';
import { EventCity, EventPerson } from '../../models/event-form.models';

@Component({
  selector: 'app-event-fields',
  standalone: true,
  imports: [FormsModule, NgageButton, NgageInput, NgageChoice],
  templateUrl: './event-fields.html',
  styleUrl: './event-fields.css',
})
export class EventFieldsComponent {
  @Input() kind = 'eventcities';
  readonly s = inject(WorkspaceService);
  readonly stages = ['Pitch', 'Planning', 'Confirmed'];
  readonly statuses = ['Upcoming', 'Ongoing', 'On Hold', 'Canceled', 'Completed'];
  readonly requirements = [
    { key: 'dbRequired' as const, label: 'DB Required' },
    { key: 'responseRequired' as const, label: 'Response Required' },
    { key: 'checkInRequired' as const, label: 'Onsite Check-in Required' },
  ];
  readonly locations = [
    {
      country: 'India',
      state: 'Maharashtra',
      city: 'Mumbai',
      venues: ['Jio World Convention Centre', 'The Westin Mumbai Garden City'],
    },
    {
      country: 'India',
      state: 'Maharashtra',
      city: 'Pune',
      venues: ['Conrad Pune', 'JW Marriott Pune'],
    },
    {
      country: 'India',
      state: 'Tamil Nadu',
      city: 'Chennai',
      venues: ['Chennai Trade Centre', 'ITC Grand Chola'],
    },
    {
      country: 'India',
      state: 'Delhi',
      city: 'New Delhi',
      venues: ['Bharat Mandapam', 'Yashobhoomi'],
    },
    {
      country: 'India',
      state: 'Karnataka',
      city: 'Bengaluru',
      venues: ['Bangalore International Exhibition Centre'],
    },
    {
      country: 'India',
      state: 'Uttar Pradesh',
      city: 'Ghaziabad',
      venues: ['Radisson Blu Kaushambi'],
    },
    {
      country: 'United Arab Emirates',
      state: 'Dubai',
      city: 'Dubai',
      venues: ['Dubai World Trade Centre'],
    },
  ];
  get values() {
    return this.s.wizard.values;
  }
  get cities(): EventCity[] {
    return this.values['City details'];
  }
  get multi() {
    return this.values['Event Type'] === 'Multi City';
  }
  get executives() {
    return this.kind === 'eventexecutives';
  }
  get people(): EventPerson[] {
    return this.values[this.executives ? 'Executive details' : 'Contact details'];
  }
  choices(label: 'Country' | 'State' | 'City', city: EventCity): string[] {
    const rows = this.locations.filter(
      (row) =>
        label === 'Country' ||
        (row.country === city.country && (label === 'State' || row.state === city.state)),
    );
    const key = label.toLowerCase() as 'country' | 'state' | 'city';
    const existing = this.s.locationOptions(label, { Country: city.country, State: city.state });
    return [
      ...new Set([...existing, ...rows.map((row) => row[key]), ...(city[key] ? [city[key]] : [])]),
    ];
  }
  locationChanged(city: EventCity, key: 'country' | 'state', value: string) {
    city[key] = value;
    if (key === 'country') city.state = '';
    city.city = '';
    city.venue = '';
  }
  venues(city: EventCity) {
    return this.locations.find((row) => row.city === city.city)?.venues || [];
  }
  addCity() {
    this.cities.push(nextEventCity(this.cities.at(-1)));
  }
  removeCity(index: number) {
    if (this.multi && this.cities.length > 2) this.cities.splice(index, 1);
  }
  addPerson() {
    this.people.push(blankPerson());
  }
  executiveChanged(index: number, value: string) {
    this.people[index].name = value;
    const existing = this.s.findExecutive(value);
    if (existing) Object.assign(this.people[index], existing);
  }
  selectContact(index: number, name: string) {
    const row = this.s.rows.Contacts.find(
      (row: any) => row.values[0] === name && row.details?.Client === this.values.Client,
    );
    const contact = this.s
      .clientContacts(this.values.Client)
      .find((person) => person.name === name);
    this.people[index] = {
      ...blankPerson(),
      name,
      email: contact?.email || row?.details?.Email || '',
      designation: row?.details?.Designation || '',
      phone1: row?.details?.['Phone 1'] || '',
      phone2: row?.details?.['Phone 2'] || '',
    };
  }
}
