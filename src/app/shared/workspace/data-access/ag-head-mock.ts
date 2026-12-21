import baseModel from '../data/model';
import { AgHeadScope } from '../../../core/permissions/ag-head-policy';
import entityEvents from '../data/ag-head/entities/Events.json';
import entityAssignment from '../data/ag-head/entities/Assignment.json';
import entityDRF from '../data/ag-head/entities/DRF.json';
import entityExtraction from '../data/ag-head/entities/Extraction.json';
import entitySample from '../data/ag-head/entities/Sample.json';
import entityLots from '../data/ag-head/entities/Lots.json';
import entityAssets from '../data/ag-head/entities/Assets.json';
import entityRegistration from '../data/ag-head/entities/Registration.json';
import entityRegApproval from '../data/ag-head/entities/RegApproval.json';
import entityReports from '../data/ag-head/entities/Reports.json';
import entityAlerts from '../data/ag-head/entities/Alerts.json';
import entityCallingTracker from '../data/ag-head/entities/CallingTracker.json';
import entityAttendanceReport from '../data/ag-head/entities/AttendanceReport.json';
import entityRegistrationForm from '../data/ag-head/entities/RegistrationForm.json';
import entityClients from '../data/ag-head/lookups/Clients.json';
import entityCountries from '../data/ag-head/lookups/Countries.json';
import entityStates from '../data/ag-head/lookups/States.json';
import entityDistricts from '../data/ag-head/lookups/Districts.json';
import entityCities from '../data/ag-head/lookups/Cities.json';
import entityIndustries from '../data/ag-head/lookups/Industries.json';
import entitySubIndustries from '../data/ag-head/lookups/SubIndustries.json';
import entitySegments from '../data/ag-head/lookups/Segments.json';
import entityDepartments from '../data/ag-head/lookups/Departments.json';
import entityDesignations from '../data/ag-head/lookups/Designations.json';
import entityProfileLevels from '../data/ag-head/lookups/ProfileLevels.json';
import entityCallStatuses from '../data/ag-head/lookups/CallStatuses.json';
import flowRequirements from '../data/ag-head/workflows/Requirements.json';
import flowAssignment from '../data/ag-head/workflows/Assignment.json';
import flowSampleFeedback from '../data/ag-head/workflows/SampleFeedback.json';
import flowAssets from '../data/ag-head/workflows/Assets.json';
import flowResponseBrief from '../data/ag-head/workflows/ResponseBrief.json';
import flowRegApproval from '../data/ag-head/workflows/RegApproval.json';
import flowRegistrationForm from '../data/ag-head/workflows/RegistrationForm.json';
import flowReports from '../data/ag-head/workflows/Reports.json';
import audience from '../data/ag-head/registrants.json';
import preview from '../data/ag-head/sample-preview.json';
import managerOptions from '../data/ag-head/lookups/demo-role-users.json';
import assignmentManagers from '../data/ag-head/lookups/ag-manager-examples.json';
import campaignExamples from '../data/ag-head/campaign-asset-examples.json';
import { MockRecord, MockManager } from '../models/ag-head-mock.models';

/** Legacy JSON is contained here; event/user/city relationships use immutable IDs.
 * Deliberate mock relation: first DB snapshot belongs to Events-1. Other inconsistent
 * source records are excluded rather than joined by their placeholder display names.
 */
export const agManagers: MockManager[] = [...managerOptions, ...assignmentManagers].filter(
  (user) => user.roles.includes('AG Manager') && user.status === 'Active',
);
export function createAgHeadModel() {
  const model = structuredClone(baseModel) as any;
  model.entities.Events = structuredClone(entityEvents);
  model.entities.Assignment = structuredClone(entityAssignment);
  model.entities.DRF = structuredClone(entityDRF);
  model.entities.Extraction = structuredClone(entityExtraction);
  model.entities.Sample = structuredClone(entitySample);
  model.entities.Lots = structuredClone(entityLots);
  model.entities.Assets = structuredClone(entityAssets);
  model.entities.Registration = structuredClone(entityRegistration);
  model.entities.RegApproval = structuredClone(entityRegApproval);
  model.entities.Reports = structuredClone(entityReports);
  model.entities.Alerts = structuredClone(entityAlerts);
  model.entities.CallingTracker = structuredClone(entityCallingTracker);
  model.entities.AttendanceReport = structuredClone(entityAttendanceReport);
  model.entities.RegistrationForm = structuredClone(entityRegistrationForm);
  model.entities.Clients = structuredClone(entityClients);
  model.entities.Countries = structuredClone(entityCountries);
  model.entities.States = structuredClone(entityStates);
  model.entities.Districts = structuredClone(entityDistricts);
  model.entities.Cities = structuredClone(entityCities);
  model.entities.Industries = structuredClone(entityIndustries);
  model.entities.SubIndustries = structuredClone(entitySubIndustries);
  model.entities.Segments = structuredClone(entitySegments);
  model.entities.Departments = structuredClone(entityDepartments);
  model.entities.Designations = structuredClone(entityDesignations);
  model.entities.ProfileLevels = structuredClone(entityProfileLevels);
  model.entities.CallStatuses = structuredClone(entityCallStatuses);
  model.flows.Requirements = structuredClone(flowRequirements);
  model.flows.Assignment = structuredClone(flowAssignment);
  model.flows.SampleFeedback = structuredClone(flowSampleFeedback);
  model.flows.Assets = structuredClone(flowAssets);
  model.flows.ResponseBrief = structuredClone(flowResponseBrief);
  model.flows.RegApproval = structuredClone(flowRegApproval);
  model.flows.RegistrationForm = structuredClone(flowRegistrationForm);
  model.flows.Reports = structuredClone(flowReports);
  model.registrants = structuredClone(audience);
  model.sampleHeaders = preview.headers;
  model.sampleRows = preview.rows.map((row) => ({
    ...row,
    eventId: 'Events-1',
    sampleId: 'Sample-1',
  }));
  const defaultRules = flowRegistrationForm.steps[1].fields[0].value;
  model.registrationDefaults = {
    rules: structuredClone(Array.isArray(defaultRules) ? defaultRules : []).map(
      (rule, index: number) => ({ ...rule, id: 'registration-field-' + (index + 1) }),
    ),
    consent:
      flowRegistrationForm.steps[2].fields.find((field) => field.label === 'Consent text')?.value ||
      '',
  };
  // No fixture people, decisions, files or publish outcomes are silently accepted as user input.
  for (const key of Object.keys(model.flows)) {
    if (
      ![
        'Requirements',
        'Assignment',
        'SampleFeedback',
        'Assets',
        'ResponseBrief',
        'RegApproval',
        'RegistrationForm',
        'Reports',
      ].includes(key)
    )
      continue;
    for (const step of model.flows[key].steps) {
      const seen = new Set<string>();
      step.fields = step.fields.filter((field: any) => {
        if (seen.has(field.label)) return false;
        seen.add(field.label);
        return true;
      });
      for (const field of step.fields) {
        if (
          ['Approver', 'Client approver', 'Evidence', 'Remarks', 'Date', 'Decision date'].includes(
            field.label,
          )
        )
          field.value = '';
        if (
          key === 'Assets' &&
          step.label === 'Content' &&
          ['Type', 'Language'].includes(field.label)
        )
          field.label = 'Content ' + field.label.toLowerCase();
      }
    }
    if (key === 'RegApproval') {
      model.flows[key].steps.find((step: any) => step.label === 'Decision').fields = model.flows[
        key
      ].steps
        .find((step: any) => step.label === 'Decision')
        .fields.filter((field: any) => !['Registrant', 'Outcome'].includes(field.label));
    }
    if (key === 'Reports')
      model.flows[key].steps.find((step: any) => step.label === 'Sharing').fields = model.flows[
        key
      ].steps
        .find((step: any) => step.label === 'Sharing')
        .fields.filter((field: any) => field.label !== 'Internal remarks');
    const fields = model.flows[key].steps.flatMap((step: any) => step.fields);
    if (!fields.some((field: any) => field.label === 'Event'))
      model.flows[key].steps[0].fields.unshift({
        label: 'Event',
        value: '',
        kind: 'select',
        required: true,
        options: ['Select event'],
      });
    for (const field of model.flows[key].steps.flatMap((step: any) => step.fields)) {
      if (field.label === 'Event') {
        field.kind = 'select';
        field.options = ['Select event'];
        field.required = true;
        field.value = '';
      }
      if (field.label === 'Manager role') {
        field.value = 'AG Manager';
        field.options = ['AG Manager'];
      }
      if (field.label === 'Managers') field.value = [];
      if (
        key === 'Assets' &&
        ['Version', 'Approved version', 'Expiry', 'Previous version'].includes(field.label)
      )
        field.value = '';
      if (key === 'Assets' && field.label === 'Option') {
        field.kind = 'select';
        field.options = ['Prepare', 'Activate'];
        field.value = 'Prepare';
      }
      if (key === 'Assets' && field.label === 'Expiry') field.kind = 'date';
      if (key === 'ResponseBrief' && field.label === 'Approval owner') {
        field.value = '';
        field.required = true;
      }
      if (key === 'RegistrationForm' && ['Opening date', 'Closing date'].includes(field.label))
        field.value = '';
      if (key === 'RegistrationForm' && field.label === 'Form status') field.value = 'Draft';
      if (key === 'RegistrationForm' && field.label === 'Field rules')
        field.value = field.value.map((rule: any, index: number) => ({
          ...rule,
          id: 'registration-field-' + (index + 1),
        }));
      if (key === 'RegApproval' && field.label === 'Authority') {
        field.kind = 'select';
        field.options = ['Record client decision'];
        field.value = 'Record client decision';
      }
      if (key === 'SampleFeedback' && field.label === 'Sample version') {
        field.kind = 'select';
        field.options = ['Select sample'];
        field.value = '';
        field.required = true;
      }
      if (key === 'SampleFeedback' && field.label === 'Overall decision') {
        field.kind = 'select';
        field.options = ['Approve', 'Request changes', 'Reject'];
        field.value = '';
        field.required = true;
      }
      if (['Assets', 'ResponseBrief'].includes(key) && field.label === 'Asset') {
        field.kind = 'select';
        field.options = ['Select approved asset'];
        field.value = '';
        field.required = true;
      }
    }
  }
  model.flows.ResponseBrief.identity = 'Event';
  model.flows.Assignment.identity = 'Event';
  return model;
}
export function createAgHeadRows(
  model: ReturnType<typeof createAgHeadModel>,
): Record<string, MockRecord[]> {
  const rows = Object.fromEntries(
    Object.entries(model.entities).map(([key, entity]: any) => [key, structuredClone(entity.seed)]),
  ) as Record<string, MockRecord[]>;
  rows['Events'].forEach((row) => {
    row.eventId = row.id;
    row.version = 1;
    row.cityIds = ['Cities-1'];
    row.details['Client Requirements Log'] = [];
  });
  // Canonical event-name match only; no ambiguous registrant/list-row join.
  rows['Registration'] = [];
  for (const key of ['RegApproval', 'Reports']) rows[key] = [];
  const event = rows['Events'][0];
  const city = rows['Cities'].find((row) => row.id === event.cityIds?.[0]);
  rows['Assets'] = campaignExamples.map((example) => {
    const approved = example.status !== 'Prepared';
    return {
      id: example.id,
      eventId: event.id,
      cityIds: [...(event.cityIds || [])],
      version: 1,
      flow: 'Assets',
      created: '2026-12-21T09:00:00.000Z',
      values: [example.name, example.version, example.channel, example.phase, example.status],
      details: {
        ...structuredClone(model.entities.Assets.seed[0].details),
        Event: event.values[0],
        Client: event.details['Client'],
        Country: city?.details['Country'] || '',
        State: city?.details['State'] || '',
        City: event.values[2],
        'Asset name': example.name,
        Type: example.channel === 'Email' ? 'Emailer' : example.channel,
        Channel: example.channel,
        'Content type': example.channel,
        Language: 'English',
        'Content language': 'English',
        Phase: example.phase,
        Subject: example.name,
        'Text version': `${example.name} for ${event.values[0]}.`,
        Version: example.version,
        'Approved version': approved ? example.version : '',
        'Client approver': approved ? 'Demo client reviewer' : '',
        Evidence: approved ? `mock-evidence/${example.id}` : '',
        Date: approved ? '2026-12-21' : '',
        Option: example.status === 'Active' ? 'Activate' : 'Prepare',
        Expiry: example.status === 'Active' ? '2027-12-31' : '',
        'Previous version': example.version === '2' ? '1' : '',
      },
      history: [
        { Action: 'Mock asset created', User: 'Demo data', Date: '2026-12-21T09:00:00.000Z' },
      ],
    };
  });
  rows['Assignment'] = assignmentManagers.map((manager, index) => ({
    id: 'Assignment-example-' + (index + 1),
    eventId: event.id,
    cityIds: [...(event.cityIds || [])],
    version: 1,
    flow: 'Assignment',
    created: '2026-12-21T09:00:00.000Z',
    values: [manager.name, 'AG', event.values[0], event.values[2], 'Assigned'],
    details: {
      Event: event.values[0],
      'Assignment coverage': index === 0 ? 'Whole event - all cities' : 'Selected cities',
      Country: city?.details['Country'] || '',
      State: city?.details['State'] || '',
      District: city?.details['District'] ? [city.details['District']] : [],
      City: [event.values[2]],
      'Manager role': 'AG Manager',
      Managers: [manager.id],
      'Manager IDs': [manager.id],
      Remarks: [
        'Coordinate the event team and registration targets.',
        'Review attendee registrations and follow-ups.',
        'Coordinate city-level audience engagement.',
      ][index],
    },
    history: [
      { Action: 'Mock assignment created', User: 'Demo data', Date: '2026-12-21T09:00:00.000Z' },
    ],
  }));
  const formStates = ['Draft', 'Published', 'Closed'] as const;
  rows['RegistrationForm'] = rows['RegistrationForm'].slice(0, 6).map((row, index) => {
    const status = formStates[index % formStates.length];
    const name = row.values[0];
    return {
      ...row,
      eventId: event.id,
      cityIds: [...(event.cityIds || [])],
      version: 1,
      flow: 'RegistrationForm',
      values: [name, event.details['Client'], event.values[0], event.values[2], status],
      details: {
        ...row.details,
        Client: event.details['Client'],
        Event: event.values[0],
        'Form name': name,
        'Form status': status,
        'Field rules': structuredClone(model.registrationDefaults.rules),
        'Public registration path': `/northstar/registration-example-${index + 1}/registration`,
      },
    };
  });
  for (const key of ['DRF', 'Extraction', 'Sample', 'Lots']) {
    rows[key] = rows[key].slice(0, 1).map((row) => ({
      ...row,
      eventId: 'Events-1',
      cityIds: ['Cities-1'],
      version: 1,
      details: { ...row.details, Event: rows['Events'][0].values[0] },
      values: row.values.map((value, index) =>
        index === model.entities[key].columns.indexOf('Event')
          ? rows['Events'][0].values[0]
          : value,
      ),
    }));
  }
  rows['Alerts'] = rows['Alerts']
    .slice(0, 1)
    .map((row) => ({ ...row, eventId: 'Events-1', cityIds: ['Cities-1'] }));
  return rows;
}
export function scopedMockRecord(row: MockRecord, scope: AgHeadScope | undefined): boolean {
  const grant = scope?.events.find((event) => event.id === (row.eventId || row.id));
  return !!grant && (!row.cityIds?.length || row.cityIds.every((id) => grant.cities.includes(id)));
}
