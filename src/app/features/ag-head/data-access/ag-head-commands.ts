import { Injectable, inject } from '@angular/core';
import { RegistrationPreviewService } from '../../events/events';
import { WorkspaceService, copy } from '../../../shared/workspace/data-access/workspace.service';
import { agManagers } from '../../../shared/workspace/data-access/ag-head-mock';
import { MockRecord } from '../../../shared/workspace/models/ag-head-mock.models';
import { WorkspaceCommandHandler } from '../../../shared/workspace/models/workspace-command-handler';
import {
  EventRegistrationConfiguration,
  ManagerAssignment,
  RegistrationDecision,
  SampleDecision,
} from '../models/ag-head.models';

/** Component-scoped mock command bridge. Owns no domain state and makes no invented API calls. */
@Injectable()
export class AgHeadCommands implements WorkspaceCommandHandler {
  private readonly previews = inject(RegistrationPreviewService);
  save(s: WorkspaceService): void {
    const w = s.wizard;
    if (!w || !s.isAgHead || !s.can(w.key)) {
      s.error = 'This action is no longer permitted.';
      return;
    }
    for (let index = 0; index < w.flow.steps.length; index++) {
      w.step = index;
      if (!s.valid()) return;
    }
    try {
      const values = copy(w.values);
      const event = s.scopedEvents.find((event: MockRecord) => event.values[0] === values.Event);
      if (!event) throw new Error('Select an event in your assigned portfolio.');
      const grant = s.agScope?.events.find((item) => item.id === event.id);
      const wholeEvent = values['Assignment coverage'] === 'Whole event - all cities';
      const cityNames: string[] = wholeEvent
        ? s.rows.Cities.filter((city: MockRecord) => event.cityIds?.includes(city.id)).map(
            (city: MockRecord) => city.details['City name'],
          )
        : [values.City].flat().filter(Boolean);
      const cityIds = wholeEvent
        ? [...(event.cityIds || [])]
        : cityNames.map((name) => {
            const city = s.rows.Cities.find(
              (city: MockRecord) => city.details['City name'] === name,
            );
            if (!city || !grant?.cities.includes(city.id))
              throw new Error('Choose cities in your assigned event scope.');
            return city.id;
          });
      if (wholeEvent && !event.cityIds.every((id: string) => grant?.cities.includes(id)))
        throw new Error('Whole-event coverage requires access to every event city.');
      const entityKey: string = w.flow.entity;
      const existing: MockRecord | undefined = w.row
        ? s.rows[entityKey].find((row: MockRecord) => row.id === w.row.id)
        : undefined;
      if (
        w.row &&
        (!existing || !s.recordInScope(existing) || existing.version !== w.expectedVersion)
      )
        throw new Error('This record changed. Reopen it before saving.');
      const id = existing?.id || entityKey + '-' + crypto.randomUUID();
      const now = new Date().toISOString();
      let status = 'Recorded';
      let commit = () => {};
      let title: string = values[w.flow.identity] || values.Event;
      const base = { eventId: event.id, cityIds, expectedVersion: w.expectedVersion || 0 };

      if (w.key === 'Assignment') {
        const command: ManagerAssignment = {
          ...base,
          coverage: wholeEvent ? 'event' : 'cities',
          managerIds: values.Managers,
          managerRole: values['Manager role'],
          remarks: values.Remarks || '',
        };
        if (
          command.managerRole !== 'AG Manager' ||
          !command.managerIds?.length ||
          command.managerIds.some(
            (id) => !agManagers.some((manager) => manager.id === id && manager.status === 'Active'),
          )
        )
          throw new Error('Choose active AG Managers.');
        if (!cityIds.length) throw new Error('Choose at least one authorized city.');
        if (
          s
            .scopedRows('Assignment')
            .some(
              (row) =>
                row.id !== id &&
                row.eventId === event.id &&
                row.details['Manager IDs']?.some((managerId: string) =>
                  command.managerIds.includes(managerId),
                ) &&
                row.cityIds.some((cityId: string) => cityIds.includes(cityId)),
            )
        )
          throw new Error('A manager already covers these cities. Edit the existing assignment.');
        values['Manager IDs'] = command.managerIds;
        title = command.managerIds
          .map((id) => agManagers.find((manager) => manager.id === id)?.name || id)
          .join(', ');
        values.Branch = 'AG';
        values.City = cityNames;
        values['Assignment coverage'] =
          command.coverage === 'event' ? 'Whole event - all cities' : 'Selected cities';
        status = 'Assigned';
      }
      if (w.key === 'RegApproval') {
        const registration = s.regs.find(
          (row) =>
            row.id === values.Registrant &&
            row.eventId === event.id &&
            row.registered &&
            s.recordInScope(row),
        );
        const command: RegistrationDecision = {
          ...base,
          expectedVersion: w.registrationVersion,
          registrationId: values.Registrant,
          authority: values.Authority,
          decision: values.Decision,
          approver: values.Approver?.trim(),
          evidence: values.Evidence?.trim(),
          remarks: values.Remarks?.trim(),
        };
        if (!registration) throw new Error('Select a saved registration in this event.');
        if (command.expectedVersion !== registration.version)
          throw new Error('The registration changed. Reselect it before deciding.');
        if (command.authority !== 'Record client decision')
          throw new Error('AG Head may record a client decision only.');
        if (
          !['Pending', 'On Hold'].includes(registration.approval) ||
          !['Approved', 'Rejected', 'On Hold', 'Pending'].includes(command.decision) ||
          registration.approval === command.decision
        )
          throw new Error(
            'This decision is not a permitted transition. Terminal decisions require client review.',
          );
        if (!command.approver || !command.evidence || !command.remarks)
          throw new Error('Provide the client approver, evidence reference and decision remarks.');
        status = command.decision;
        commit = () => {
          registration.history = [
            ...(registration.history || []),
            {
              from: registration.approval,
              to: command.decision,
              actor: s.auth.session?.id,
              approver: command.approver,
              evidence: command.evidence,
              at: now,
            },
          ];
          registration.approval = command.decision;
          registration.version++;
          const terminal = ['Approved', 'Rejected'].includes(command.decision);
          registration.decidedAt = terminal ? now : '';
          registration.decidedBy = terminal ? s.auth.session?.name : '';
          registration.clientApprover = terminal ? command.approver : '';
          const row = s.rows.Registration.find((row: MockRecord) => row.id === registration.id);
          if (row) {
            row.values[4] = command.decision;
            row.details['Approval status'] = command.decision;
            row.version = registration.version;
          }
        };
      }
      if (w.key === 'SampleFeedback') {
        const sample = s
          .scopedRows('Sample')
          .find(
            (row) =>
              row.id === values['Sample version'] &&
              row.eventId === event.id &&
              row.flow !== 'SampleFeedback',
          );
        const command: SampleDecision = {
          ...base,
          expectedVersion: w.sampleVersion,
          sampleId: sample?.id,
          snapshotId: values.Snapshot,
          outcome: values['Overall decision'],
          rowDecision: values['Row decision'] || '',
          remarks: values.Remarks?.trim(),
        };
        if (!sample || command.expectedVersion !== sample.version)
          throw new Error('Select the current sample version again.');
        if (sample.details.Snapshot !== command.snapshotId)
          throw new Error('The snapshot does not match the selected sample.');
        if (!['Approve', 'Request changes', 'Reject'].includes(command.outcome) || !command.remarks)
          throw new Error('Choose a sample decision and enter feedback.');
        status = {
          Approve: 'Approved',
          'Request changes': 'Changes requested',
          Reject: 'Rejected',
        }[command.outcome];
        values.Outcome = status;
        values['Sample ID'] = sample.id;
        title = sample.values[0] + ' feedback';
        commit = () => {
          sample.values[4] = status;
          sample.version++;
          sample.history = [
            ...sample.history,
            { Action: 'Feedback: ' + status, User: s.auth.session?.name || '', Date: now },
          ];
        };
      }
      if (w.key === 'Assets') {
        if (!values['Asset name']?.trim() || !values.Version?.trim())
          throw new Error('Enter an asset name and version.');
        if (values['Approved version']) {
          if (
            values['Approved version'] !== values.Version ||
            !values['Client approver']?.trim() ||
            !values.Evidence?.trim()
          )
            throw new Error(
              'Approval requires matching version, client approver and evidence reference.',
            );
          status = 'Approved';
        } else status = 'Prepared';
        if (values.Option === 'Activate') {
          if (status !== 'Approved' || !values.Expiry || values.Expiry <= now.slice(0, 10))
            throw new Error('Activation requires an approved version and future expiry.');
          status = 'Active';
        }
        if (
          existing &&
          ['Approved', 'Active'].includes(existing.values[4]) &&
          existing.details['Version'] === values.Version
        )
          throw new Error('Approved content is immutable. Create a new version.');
      }
      if (w.key === 'ResponseBrief') {
        const asset = s
          .scopedRows('Assets')
          .find(
            (row) =>
              row.id === values.Asset &&
              row.eventId === event.id &&
              row.flow === 'Assets' &&
              ['Approved', 'Active'].includes(row.values[4]),
          );
        if (!asset) throw new Error('Select an approved campaign asset for this event.');
        for (const label of ['Registration target', 'Attendance target'])
          if (!/^\d+$/.test(String(values[label])))
            throw new Error(label + ' must be a non-negative whole number.');
        if (!values['Approval owner']?.trim()) throw new Error('Enter the brief approval owner.');
        status = 'Ready';
        title = values.Event + ' response brief';
      }
      if (w.key === 'RegistrationForm') {
        const client = s.rows.Clients.find(
          (client: MockRecord) => client.values[0] === event.details.Client,
        );
        const command: EventRegistrationConfiguration = {
          ...base,
          clientId: client?.id,
          rules: copy(values['Field rules']),
          override: values['Override client defaults'] === 'Yes',
          status: values['Form status'],
          opens: values['Opening date'],
          closes: values['Closing date'],
          consent: values['Consent text']?.trim(),
          path: values['Public registration path'],
        };
        if (!command.override) {
          command.rules = copy(s.m.registrationDefaults.rules);
          command.consent = s.m.registrationDefaults.consent;
        }
        if (
          values.Client !== event.details.Client ||
          !command.clientId ||
          !s.agScope?.clients.includes(command.clientId)
        )
          throw new Error('The form client must match the selected event.');
        if (
          !command.rules?.length ||
          new Set(command.rules.map((rule) => rule.id)).size !== command.rules.length ||
          new Set(command.rules.map((rule) => rule.Field)).size !== command.rules.length ||
          new Set(command.rules.map((rule) => rule.Order)).size !== command.rules.length
        )
          throw new Error('Field IDs, labels and order must be unique.');
        command.rules.forEach((rule) => {
          if (!rule.Visible) rule.Required = false;
          if (!Number.isInteger(Number(rule.Order)) || Number(rule.Order) < 1)
            throw new Error('Field order must be a positive integer.');
        });
        if (command.opens && command.closes && command.opens > command.closes)
          throw new Error('Opening date must be on or before closing date.');
        if (!['Draft', 'Published', 'Closed'].includes(command.status))
          throw new Error('Choose a valid form state.');
        if (
          command.status === 'Published' &&
          (!command.consent || !command.opens || !command.closes)
        )
          throw new Error('Publishing requires consent and opening/closing dates.');
        if (!/^\/[a-z0-9-]+\/[a-z0-9-]+\/registration$/.test(command.path))
          throw new Error('Use a local /client/event/registration path.');
        if (
          Object.entries(s.configs).some(
            ([key, config]: any) => key !== event.id && config.path === command.path,
          )
        )
          throw new Error('This registration path is already in use.');
        values['Field rules'] = command.rules;
        values['Consent text'] = command.consent;
        status = command.status;
        commit = () => {
          const config = {
            ...command,
            message: values['Thank-you message'],
            logo: values['Client logo preview'],
            banner: values['Banner preview'],
          };
          s.configs[event.id] = config;
          this.previews.publish({ config, eventName: values.Event, clientName: values.Client });
        };
      }
      if (w.key === 'Reports') {
        values['Registered personal data'] = 'Excluded';
        values['Internal remarks'] = 'Excluded';
        values['Delivery status'] = 'Prepared locally; no delivery service';
        status = 'Prepared';
      }
      const columns: string[] = s.m.entities[entityKey].columns;
      const projected = columns.map((column, index) => {
        if (index === 0) return title;
        if (index === 4) return status;
        if (column === 'Event') return values.Event;
        if (column === 'City') return cityNames.join(', ');
        if (column === 'Manager')
          return (
            values.Managers?.map(
              (id: string) => agManagers.find((manager) => manager.id === id)?.name,
            ).join(', ') || ''
          );
        return String(values[column] || '');
      });
      const row: MockRecord = {
        id,
        eventId: event.id,
        cityIds,
        version: (existing?.version || 0) + 1,
        flow: w.key,
        values: projected,
        details: { ...values, 'Event ID': event.id, 'City IDs': cityIds },
        created: existing?.created || now,
        history: [
          ...(existing?.history || []),
          { Action: existing ? 'Updated' : 'Created', User: s.auth.session?.name || '', Date: now },
        ],
      };
      // All validation completes before any state mutation. Memory commands are synchronous and atomic.
      commit();
      if (existing)
        s.rows[entityKey] = s.rows[entityKey].map((item: MockRecord) =>
          item.id === id ? row : item,
        );
      else s.rows[entityKey].unshift(row);
      delete s.drafts[s.draftKey()];
      s.wizard = null;
      s.key = entityKey;
      s.view = 'list';
      s.notice = 'Saved in this mock session: ' + title;
      s.error = '';
    } catch (error) {
      s.error =
        error instanceof Error ? error.message : 'Could not save. Your entries have been retained.';
    }
  }
}
