# AG Head integration

The `/ag-head` lazy route composes the existing workspace shell, event dashboard,
requirements log, record forms/review, sample preview and reports. The existing
login destination `/app` redirects AG Head sessions here. Direct links use
`/ag-head?workspace=Assignment` (or another authorized workspace key); guards,
menus, actions and commands use `core/permissions/ag-head-policy.ts`.

The application still uses its existing demo sign-in adapter. No credentials or
accounts were imported from the migration package. `postman.json` defines only
authentication/account/access-management APIs, with no event, assignment, sample,
campaign, registration or reporting operations. These operations therefore use
explicit in-memory mocks, without invented HTTP endpoints or browser persistence.

## Capability mapping

| Migration flow   | Reused owner and behavior                                                                                                                       |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Requirements     | Events: opens the actual event detail log; append-only author/time history, city validation, recoverable file reading, 1 MB total per entry     |
| Assignment       | Events/manager assignments: whole event or selected cities, active eligible manager IDs, overlap and version checks                             |
| SampleFeedback   | DB workspace/Sample: immutable sample ID/snapshot, feedback record and source sample status/history                                             |
| Assets           | Campaign assets: distinct asset/content type and language, version approval, activation and expiry checks                                       |
| ResponseBrief    | Campaign assets/handover: separate record identity, explicit event, approved asset ID, weekly targets and approval owner                        |
| RegApproval      | Registrations: canonical saved registration ID, client evidence, permitted transitions, concurrency and history                                 |
| RegistrationForm | Events: stable field IDs, visibility/required/order, event override or inherited read-only mock defaults, consent, dates, publish state, URL/QR |
| Reports          | Reports & tracking: existing audience/entity summaries, filters, charts, pagination, CSV/Excel/print, local preparation without delivery        |

`AgHeadCommands` is a component-scoped command bridge. It owns no records or
global workspace state: the existing `WorkspaceService` continues to own the
workspace, forms, selection and drafts. The optional shared command port avoids
importing a role feature into the shared workspace. Existing template-driven
forms and controls remain in use; this change does not migrate their value owner.
Commands map the legacy form boundary into typed contracts in `models/`.

## Fourteen workspace access decisions

| Workspace key    | Access                                                         |
| ---------------- | -------------------------------------------------------------- |
| Events           | Read, append requirements; no event editing/creation           |
| Assignment       | Read/manage AG Manager assignments                             |
| DRF              | Read scoped progress; no creation                              |
| Extraction       | Read scoped progress; no execution                             |
| Sample           | Safe preview; no sample download                               |
| Lots             | Read scoped progress; no handover                              |
| Assets           | Manage campaign assets and response briefs                     |
| Registration     | Read masked canonical registrations                            |
| RegApproval      | Record evidenced client decisions                              |
| Reports          | Read summaries; export only with explicit summary-export grant |
| Alerts           | Header/list/detail, session-local read history                 |
| CallingTracker   | Aggregated calling reports; no caller/contact detail export    |
| AttendanceReport | Registration/attendance reconciliation; no check-in command    |
| RegistrationForm | Event form configuration; no client-default editing            |

Clients/access administration/master maintenance/wishlist/response operations,
telecaller queues/contact proposals/check-in are denied. Selector lookups do not
grant access to their management pages. Unknown/missing/revoked grants deny both
navigation and commands. Sample downloads remain denied even if a broad sample
manage level is supplied to an AG Head session. Registration approval, confirmation
and attendance remain independent.

## Explicit mock policies and data normalization

- Only active **AG Managers** are assignable. The eligible fixture selector uses
  immutable IDs, with labels only for display. Whole-event coverage requires every
  event city to be included in the authenticated portfolio.
- `AuthUser.agHeadScope` holds the client/event/city IDs and operation grants.
  The existing mock login adapter deliberately supplies `Clients-1`, `Events-1`,
  `Cities-1`. Production must supply trusted server scope instead. Client scope is
  checked independently of event/city scope. Identity/scope changes clear prior
  selection and drafts. Draft keys include identity, scope, event, task and record.
- AG Head records client decisions; it cannot grant itself direct approval
  authority. Pending/On Hold may transition to a different pending/hold/approved/
  rejected outcome with approver, evidence reference and remarks. Terminal outcomes
  require client review outside this mock. Holds clear terminal timestamps while
  preserving decision history. Decisions are single-registration, never bulk.
- Approved asset content is immutable at the same version. A matching approved
  version, approver and evidence are required for approval; activation additionally
  requires future expiry. Brief readiness requires an approved event asset,
  non-negative weekly targets and an approval owner. Activation is a mock state,
  not provider delivery. Sample feedback records its snapshot and updates the
  sample state/history without changing the snapshot data.
- Client defaults are read-only mock schema defaults from the provided form
  workflow. Choosing no event override uses those rules/consent. Publishing an
  override validates unique fields/order, hidden→optional, consent, date range
  and a local registration path. The feature-owned event preview service exposes
  published configurations to the existing public page in the same application
  instance, with publish/window checks. It clears on identity/scope change.
- Only summary reports export. Calling stays aggregate, personal data stays
  masked, and sample/contact list exports are denied. The existing exporter
  handles CSV formula escaping, inline-string Excel and popup failure feedback.
  AG Head exports do not persist browser export history. Reporting keeps the
  existing submission/check-in/event-start/last-call date bases and inclusive
  filters; undated facts are excluded by a date filter.
- Required fixture files were copied, unchanged, into
  `shared/workspace/data/ag-head/` so builds do not depend on the ignored migration
  directory. The adapter explicitly relates the first DRF/extraction/sample/lot
  snapshot to `Events-1`/`Cities-1` for an end-to-end mock. Other inconsistent
  placeholder event rows are excluded. Canonical registrants join only by exact
  event/city match into immutable IDs; presentation Registration/RegApproval
  seeds are not used as registrant IDs. Decisions and effective form
  configurations begin empty. Manager assignments include three scoped examples
  and Campaign Assets includes five event-linked examples with Prepared, Approved and Active statuses.
  linked to active AG Manager lookup IDs. The Registration Forms table includes six scoped
  example records in Draft, Published and Closed states; these examples do not
  populate effective public configurations. Requirements begin with no fabricated log history.

## Backend dependencies and verification limits

Production enablement requires authenticated grants/scope, eligible manager
lookups, event/city/registration IDs, authoritative transitions, version/conflict
responses, idempotency, server audit, secure attachment/evidence references,
publication/default configuration and public submission APIs, plus scoped report
and export projections. The mock business choices above need product/backend
agreement before production enablement. No server validation envelope exists for
these domains, so no fake server errors or success responses are presented.

Workspace mutations/drafts live for the mounted workspace; refresh, sign-out or
scope/identity change resets them. Public form preview configuration lives in
memory in the same browser application instance; it is not a deployed public
form, and submissions are preview-local rather than durably shared registrations.
Requirement attachments are validated/read in memory, not uploaded. Evidence
fields are mock reference text, not secure stored files. No report email/job is
sent. A real transport's loading/retry/validation/conflict UI and independent
browser/public interoperability must be verified when those contracts exist.

Acceptance tests cover all fourteen read/eight write policies, direct-route
denial, shell/form rendering, scope/revocation, duplicate assignments, sample
privacy, asset/brief linkage, publication, decision concurrency/history,
requirements, drafts and aggregate report scoping. Run the project's production
build and Vitest suite; no lint or browser E2E script is configured.
