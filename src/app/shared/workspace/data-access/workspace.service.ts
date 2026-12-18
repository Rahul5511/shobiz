import { ListQuery, ListPagination } from '../models/list-pagination';
import {
  nextEventCity,
  blankPerson,
  loadEventCities,
  eventRollup,
  eventCitiesError,
} from './event-form';
import {
  RoleAccess,
  PII_MODULES,
  normalizePii,
  combineRoleAccess,
  canonicalRole,
  hasPlatformAdmin,
  exceedsAccess,
  ENTITY_FEATURES,
  entityPiiModule,
  isPiiField,
  maskPersonalDetails,
} from '../../../core/permissions/role-access';
import {
  PermissionValues,
  PermissionRole,
  PermissionChange,
  PERMISSION_FEATURES,
  permissionRoles,
  initialPermissionValues,
  validPermissionOptions,
  permissionCellKey,
  legacyMapping,
} from '../../../core/permissions/feature-permissions';
import {
  InvitationPreview,
  RelatedAssignment,
  ExportContext,
  PreparedShare,
} from '../models/review.models';
import { Injectable, inject, signal, computed, PendingTasks } from '@angular/core';
import { ROLE_API_GATEWAY, WorkspaceRoleRecord } from '../models/role-api-gateway';
import { USER_API_GATEWAY, WorkspaceUserRecord, UserAssignmentIds } from '../models/user-api-gateway';
import { AuthService } from '../../../core/services/login/platform-admin-session';
import model from '../data/model';
import QRCode from 'qrcode';
import { buildUserHierarchy } from '../models/user-hierarchy';
import { EventRequirementEntry, EventCityListRow } from '../models/event-form.models';
import {
  normalizeRoleScopes,
  validRoleScopes,
  roleScopeSummary,
  roleScopeRows,
} from '../../../core/permissions/role-scopes';
import {
  PLATFORM_ADMIN_ENTITIES,
  PLATFORM_ADMIN_WORKFLOWS,
  canCreatePlatformAdminRecord,
  canOpenPlatformAdminPage,
} from '../../../core/permissions/platform-admin-policy';
export const copy = (x: any) => JSON.parse(JSON.stringify(x));
@Injectable()
export class WorkspaceService {
  private readonly roleApi = inject(ROLE_API_GATEWAY, { optional: true });
  private readonly pendingTasks = inject(PendingTasks);
  private readonly userApi = inject(USER_API_GATEWAY, { optional: true });
  userPagination: ListPagination = { page: 0, size: 10, totalElements: 0, totalPages: 0 };
  rolePagination: ListPagination = { page: 0, size: 10, totalElements: 0, totalPages: 0 };
  private roleListRecords: WorkspaceRoleRecord[] = [];
  get listPagination(): ListPagination | null {
    return this.key === 'Admin' && this.userApi?.loadPage ? this.userPagination
      : this.key === 'RoleBuilder' && this.roleApi?.loadPage ? this.rolePagination : null;
  }
  private userListLoading = false;
  private roleListLoading = false;
  get initialUserLoading() { return this.userReadState() === 'loading' && (!this.usersLoaded || !this.userListLoading); }
  get initialRoleLoading() { return this.roleReadState() === 'loading' && (!this.rolesLoaded || !this.roleListLoading); }
  private pageKey(query: ListQuery): string { return JSON.stringify([query.page, query.size, query.search || '', query.keyword || '', query.status || '']); }
  changeListPage(query: ListQuery): void {
    if (this.key === 'Admin') {
      if (this.userSaving()) return;
      this.userPagination = { ...this.userPagination, ...query };
      void this.loadApiUsers();
    } else if (this.key === 'RoleBuilder') {
      if (this.roleSaving()) return;
      this.rolePagination = { ...this.rolePagination, ...query };
      void this.loadApiRoles();
    }
  }
  get usersApiEnabled(): boolean { return this.userApi !== null; }
  private usersLoaded = false;
  private userRequestPending = false;
  readonly userReadState = signal<'idle' | 'loading' | 'ready' | 'error'>('idle');
  readonly userReadError = signal('');
  readonly userSaving = signal(false);
  readonly userStatusPendingId = signal<string | null>(null);
  readonly userSuccess = signal('');
  readonly recordSaving = computed(() => this.roleSaving() || this.userSaving());
  private readonly localUserDetails = new Map<string, Record<string, any>>();
  private roleRequestPending = false;
  private rolesLoaded = false;
  readonly roleReadState = signal<'idle' | 'loading' | 'ready' | 'error'>('idle');
  readonly roleReadError = signal('');
  readonly roleSaving = signal(false);
  readonly roleSaveSuccess = signal('');
  private readonly localRolePii = new Map<string, unknown>();
  auth = inject(AuthService);
  m: any = model;
  rows: any = {};
  regs: any[] = [];
  drafts: any = {};
  grants: any = {};
  configs: any = {};
  featurePermissionValues: PermissionValues = {};
  view = 'dashboard';
  key = '';
  wizard: any = null;
  selected: any = null;
  notice = '';
  error = '';
  feedbackAttempt = 0;
  noticeAttempt = 0;
  invalidField = '';
  event = 'Northstar Roadshow';
  reportType = 'attendance';
  search = '';
  search2 = '';
  agent = 'All';
  date = '2026-11-07';
  limit = 5;
  reportPage = 1;
  qrImage = '';
  publicEvent = 'Northstar Roadshow';
  publicClient = 'Northstar Technologies';
  receipt: any = null;
  mobileMenu = false;
  permissionQuery = '';
  openSection: string | null = null;
  eventClientFilter = '';
  eventStageFilter = '';
  eventDateSort = true;
  preparedNotifications: {
    id: string;
    clientId: string;
    name: string;
    email: string;
    status: string;
    created: string;
  }[] = [];
  userView = 'list';
  userHierarchyQuery = '';
  pendingSuccessors: Record<string, string> = {};
  invitations: InvitationPreview[] = [];
  shares: PreparedShare[] = [];
  pendingAssignments: (RelatedAssignment & { previousUser: string })[] = [];
  disableTarget: any = null;
  disableSuccessor = '';
  disableSuccessors: Record<string, string> = {};
  disableAssignments: RelatedAssignment[] = [];
  relatedPanel: { title: string; rows: unknown[][] } | null = null;
  constructor() {
    this.resetData(false);
    try {
      let saved = JSON.parse(localStorage.getItem('ngage-demo-data') || 'null');
      if (saved) {
        const savedRows = { ...saved.rows };
        if (this.userApi) delete savedRows.Admin;
        if (this.roleApi) {
          for (const row of saved.rows?.RoleBuilder || []) {
            if (row.id && row.details?.['Contact details access'])
              this.localRolePii.set(row.id, row.details['Contact details access']);
          }
          delete savedRows.RoleBuilder;
          delete savedRows.RolePermissions;
        }
        for (const [id, pii] of Object.entries(saved.localRolePii || {})) this.localRolePii.set(id, pii);
        this.rows = { ...this.rows, ...savedRows };
        this.regs = saved.regs || this.regs;
        this.drafts = saved.drafts || {};
        this.grants = this.roleApi ? {} : saved.grants || {};
        this.configs = saved.configs || {};
        this.featurePermissionValues = this.roleApi ? {} : saved.featurePermissionValues || {};
        this.preparedNotifications = saved.preparedNotifications || [];
        this.invitations = saved.invitations || [];
        this.shares = saved.shares || [];
        this.pendingAssignments = saved.pendingAssignments || [];
        // Rewrite legacy snapshots without cached API-owned records.
        if (this.userApi || this.roleApi) this.persist();
      }
    } catch {}
    this.ensureStaticAssignmentIds();
    this.migrateReviewData();
  }
  get sessionRoles(): string[] {
    return (this.auth.session?.roles || [this.auth.session?.role || ''])
      .filter(Boolean)
      .map(canonicalRole);
  }
  hasRole(role: string): boolean {
    return this.sessionRoles.includes(canonicalRole(role));
  }
  get isPlatformAdmin() {
    return hasPlatformAdmin(this.sessionRoles);
  }
  // Compatibility for presentation only; authorization always uses combined access.
  get role() {
    return this.isPlatformAdmin ? 'Super User' : [...this.sessionRoles].sort()[0] || '';
  }
  get effectiveAccess() {
    return this.accessForRoles(this.sessionRoles);
  }
  accessForRoles(names: readonly string[]): RoleAccess {
    const all: PermissionRole[] = this.roleApi
      ? (this.rows.RoleBuilder || []).map((row: any) => ({
          id: row.id,
          name: row.values[0],
          abbreviation: row.details?.['Role Code'] || '',
          fixed: row.locked,
          apiManaged: true,
          type: row.details?.['Role type'] || 'Internal',
          permissions: row.details?.['Feature permissions'] || {},
        }))
      : permissionRoles(this.rows.RoleBuilder || []);
    const values = this.roleApi
      ? Object.fromEntries(all.map((role: any) => [role.id, role.permissions]))
      : initialPermissionValues(all, PERMISSION_FEATURES, this.featurePermissionValues);
    return combineRoleAccess(
      names.map((name) => {
        const canonical = canonicalRole(name);
        const role = all.find((role) => canonicalRole(role.name) === canonical);
        const stored = this.rows.RoleBuilder?.find(
          (row: any) => canonicalRole(row.values[0]) === canonical,
        );
        const admin = canonical === 'Super User';
        return {
          permissions: role ? values[role.id] : {},
          scopes: normalizeRoleScopes(
            stored?.details?.['Module scopes'],
            admin ? 'All' : 'Assigned',
          ),
          pii: normalizePii(stored?.details?.['Contact details access'], admin),
          canAdd: admin ? this.allRoleOptions() : stored?.details?.['Can add'] || [],
        };
      }),
    );
  }
  canViewPii(module: 'Database' | 'Registrations' | 'Response'): boolean {
    return this.effectiveAccess.pii[module] === 'With PII';
  }
  contactProjection<T>(value: T, module: 'Database' | 'Registrations' | 'Response'): T {
    return this.canViewPii(module) ? copy(value) : maskPersonalDetails(value);
  }
  projectRecord(row: any, key: string): any {
    const module = entityPiiModule(key);
    if (!module || this.canViewPii(module)) return row;
    return {
      ...row,
      details: maskPersonalDetails(row.details || {}),
      values: row.values.map((value: unknown, i: number) =>
        isPiiField(this.m.entities[key]?.columns[i] || '') ? 'Restricted' : value,
      ),
    };
  }
  get registrationRows(): any[] {
    const visible = new Set(this.scopedEvents.map((event: any) => event.values[0]));
    return this.contactProjection(
      this.regs.filter((row) => visible.has(row.event)),
      'Registrations',
    );
  }
  reportColumns(columns: string[], module: 'Database' | 'Registrations' | 'Response'): string[] {
    return this.canViewPii(module) ? columns : columns.filter((column) => !isPiiField(column));
  }
  readonly piiModules = PII_MODULES;
  readonly piiRows = (value: unknown) => Object.entries(normalizePii(value));
  allRoleOptions(): string[] {
    if (this.userApi && this.usersLoaded && (this.key === 'Admin' || this.wizard?.key === 'UserRoleGrant')) return this.userApi.roleOptions();
    if (this.roleApi)
      return this.rows.RoleBuilder.filter((row: any) => row.values[4] === 'Active').map(
        (row: any) => row.values[0],
      );
    return [
      ...new Set<string>([
        ...this.m.roles,
        ...this.rows.RoleBuilder.filter(
          (row: any) => row.values[4] === 'Active' && !row.locked,
        ).map((row: any) => row.values[0]),
      ]),
    ];
  }
  get roleTypeLocked(): boolean {
    const row = this.wizard?.row;
    return (
      !!row &&
      (!!row.details?.['Role type locked'] ||
        this.rows.Admin.some((user: any) => user.details?.Roles?.includes(row.values[0])) ||
        this.auth.users.some((user: any) => user.roles.includes(row.values[0])))
    );
  }
  copyRole(name: string) {
    const w = this.wizard;
    if (!w || w.key !== 'RoleBuilder' || w.row) return;
    if (!name) {
      w.grants = [];
      Object.assign(w.values, {
        'Copy from existing role': '',
        'Role type': 'Internal',
        'Feature permissions': { 'reports-and-downloads': 'V' },
        'Module scopes': normalizeRoleScopes({}),
        'Contact details access': normalizePii({}),
        'Can add': [],
      });
      w.canAddAcknowledged = false;
      return;
    }
    const source = this.rows.RoleBuilder.find(
      (row: any) => canonicalRole(row.values[0]) === canonicalRole(name),
    );
    const access = this.accessForRoles([name]);
    w.grants = copy(source?.grants || this.grants[name] || []);
    if (!source)
      w.grants = Object.entries(legacyMapping)
        .filter(
          ([, [feature, level]]) =>
            access.permissions[feature] === 'M' || access.permissions[feature] === level,
        )
        .map(([code]) => code);
    w.values['Feature permissions'] = copy(access.permissions);
    w.values['Role type'] =
      source?.details?.['Role type'] ||
      (canonicalRole(name) === 'Client Contact' ? 'Client' : 'Internal');
    w.values['Module scopes'] = copy(access.scopes);
    w.values['Contact details access'] = copy(access.pii);
    w.values['Can add'] = copy(access.canAdd);
    w.values['Copy from existing role'] = name;
    w.canAddAcknowledged = false;
  }
  roleSummary(
    values = this.reviewValues,
    grants = this.wizard?.grants || this.selected?.grants || [],
  ) {
    const record = {
      id: 'preview',
      values: [values['Role Name'] || 'Preview'],
      grants,
      details: values,
    };
    const role = permissionRoles([record]).find((role) => role.id === 'custom-preview');
    const permissions =
      !this.wizard && this.selected
        ? this.accessForRoles([this.selected.values[0]]).permissions
        : values['Feature permissions'] || role?.permissions || {};
    return this.roleFeatures.filter(
      (feature) => permissions[feature.id] && permissions[feature.id] !== 'N',
    ).map((feature) => [feature.name, permissions[feature.id] === 'M' ? 'Manage' : 'View']);
  }
  get canAddWarning(): string[] {
    if (this.wizard?.key !== 'RoleBuilder') return [];
    const w = this.wizard;
    const record = {
      id: 'warning',
      values: ['Warning preview'],
      grants: w.grants,
      details: w.values,
    };
    const preview = permissionRoles([record]).find((role) => role.id === 'custom-warning');
    const owner: RoleAccess = {
      permissions: w.values['Feature permissions'] || preview?.permissions || {},
      scopes: normalizeRoleScopes(w.values['Module scopes']),
      pii: normalizePii(w.values['Contact details access']),
      canAdd: w.values['Can add'] || [],
    };
    return owner.canAdd.filter((name) => exceedsAccess(this.accessForRoles([name]), owner));
  }
  get roleFeatures() {
    return this.roleApi ? this.roleApi.permissionFeatures() : PERMISSION_FEATURES;
  }
  readonly roleModuleLevels = ['N', 'V', 'M'] as const;
  readonly roleModuleLabels = { N: 'None', V: 'View', M: 'Manage' };
  roleModuleExpanded: Record<string, boolean> = {};
  roleFeatureCount(features = this.roleFeatures): number {
    return features.filter(
      (feature) => (this.wizard?.values['Feature permissions']?.[feature.id] || 'N') !== 'N',
    ).length;
  }
  roleModuleLevel(group: { features: typeof PERMISSION_FEATURES }) {
    const levels = group.features.map(
      (feature) => this.wizard.values['Feature permissions']?.[feature.id] || 'N',
    );
    return levels.every((level) => level === levels[0]) ? levels[0] : 'Custom';
  }
  roleModuleOptions(group: { features: typeof PERMISSION_FEATURES }) {
    return this.roleModuleLevels.filter((level) =>
      group.features.every((feature) => this.roleFeatureOptions(feature).includes(level)),
    );
  }
  setRoleModule(
    group: { module: string; features: typeof PERMISSION_FEATURES },
    level: 'N' | 'V' | 'M',
  ) {
    if (!this.roleModuleOptions(group).includes(level)) return;
    for (const feature of group.features) this.setRoleFeature(feature.id, level);
    this.roleModuleExpanded[group.module] = true;
  }
  isPiiModule(module: string): boolean {
    return this.piiModules.some((item) => item === module);
  }
  get roleFeatureGroups() {
    const features = this.roleFeatures;
    return [...new Set(features.map((feature) => feature.module))].map((module) => ({
      module,
      features: features.filter((feature) => feature.module === module),
    }));
  }
  roleFeatureOptions(feature: any) {
    if (this.roleApi)
      return (
        this.roleApi.permissionFeatures().find((item) => item.id === feature.id)?.allowedLevels || [
          'N',
        ]
      );
    return validPermissionOptions(
      {
        id: 'draft',
        name: '',
        abbreviation: '',
        fixed: false,
        type: this.wizard?.values['Role type'] === 'Client' ? 'Client' : 'Internal',
        permissions: {},
      },
      feature,
    );
  }
  setRoleFeature(feature: string, level: 'N' | 'V' | 'M') {
    const w = this.wizard;
    const definition = this.roleFeatures.find((item) => item.id === feature);
    if (!definition || !this.roleFeatureOptions(definition).includes(level)) return;
    w.values['Feature permissions'] = { ...w.values['Feature permissions'], [feature]: level };
    w.grants = w.grants.filter((code: string) => legacyMapping[code]?.[0] !== feature);
    for (const [code, mapping] of Object.entries(legacyMapping))
      if (mapping[0] === feature && (mapping[1] === level || (level === 'M' && mapping[1] === 'V')))
        w.grants.push(code);
    w.canAddAcknowledged = false;
  }
  setPii(module: string, level: string) {
    this.setField(
      { label: 'Contact details access' },
      { ...this.wizard.values['Contact details access'], [module]: level },
    );
  }
  toggleCanAdd(name: string, checked: boolean) {
    const w = this.wizard;
    const current: string[] = w.values['Can add'] || [];
    this.setField(
      { label: 'Can add' },
      checked ? [...new Set([...current, name])] : current.filter((role) => role !== name),
    );
  }
  reviewCanAdd() {
    this.wizard.step = this.wizard.flow.steps.findIndex((step: any) => step.label === 'Permissions');
    this.wizard.canAddAcknowledged = false;
  }
  get roleName() {
    return this.roleLabels(this.sessionRoles);
  }
  labelRole(r: string) {
    return r === 'Super User' ? 'Platform Admin' : r;
  }
  get entities() {
    return this.isPlatformAdmin
      ? PLATFORM_ADMIN_ENTITIES
      : Object.keys(ENTITY_FEATURES).filter(
          (key) =>
            this.m.entities[key] &&
            ['M', 'V'].includes(this.effectiveAccess.permissions[ENTITY_FEATURES[key]]),
        );
  }
  get flowKeys() {
    return this.isPlatformAdmin
      ? PLATFORM_ADMIN_WORKFLOWS
      : Object.keys(this.m.flows).filter(
          (key) =>
            this.effectiveAccess.permissions[ENTITY_FEATURES[key]] === 'M' ||
            (key === 'Admin' && this.effectiveAccess.canAdd.length > 0),
        );
  }
  can(k: string) {
    return this.flowKeys.includes(k);
  }
  canCreate(k: string) {
    return this.isPlatformAdmin ? canCreatePlatformAdminRecord(k) : this.can(k);
  }
  masterFocusRequest = signal(0);
  accessible(k: string) {
    return (
      this.entities.includes(k) ||
      (k === 'Admin' && this.effectiveAccess.canAdd.length > 0) ||
      (this.isPlatformAdmin && k === 'RolePermissions')
    );
  }
  resetData(persist = true) {
    this.rows = Object.fromEntries(
      Object.entries(this.m.entities).map(([k, e]: any) => [k, copy(e.seed)]),
    );
    this.regs = copy(this.m.registrants);
    this.drafts = {};
    this.grants = {};
    this.configs = {};
    this.featurePermissionValues = {};
    this.notice = 'Demo data reset.';
    if (persist) this.persist();
  }
  persist() {
    this.ensureStaticAssignmentIds();
    const rows = { ...this.rows };
    if (this.userApi) delete rows.Admin;
    if (this.roleApi) {
      for (const row of rows.RoleBuilder || []) {
        if (row.id && row.details?.['Contact details access'])
          this.localRolePii.set(row.id, row.details['Contact details access']);
      }
      delete rows.RoleBuilder;
      delete rows.RolePermissions;
    }
    try {
      localStorage.setItem(
        'ngage-demo-data',
        JSON.stringify({
          rows,
          localRolePii: Object.fromEntries(this.localRolePii),
          regs: this.regs,
          drafts: this.drafts,
          grants: this.roleApi ? {} : this.grants,
          configs: this.configs,
          featurePermissionValues: this.roleApi ? {} : this.featurePermissionValues,
          preparedNotifications: this.preparedNotifications,
          invitations: this.invitations,
          shares: this.shares,
          pendingAssignments: this.pendingAssignments,
        }),
      );
      return true;
    } catch {
      this.error = 'Browser storage is full. Export or reset demo data.';
      return false;
    }
  }
  dashboard() {
    this.view = 'dashboard';
    this.key = '';
    this.wizard = null;
    this.error = '';
    this.notice = '';
    this.reportPage = 1;
    this.openSection = null;
    this.mobileMenu = false;
  }
  nav(k: string) {
    if (!this.accessible(k)) {
      this.error = 'This workspace is not available to this role.';
      return;
    }
    this.wizard = null;
    this.selected = null;
    this.relatedPanel = null;
    this.key = k;
    this.view =
      k === 'RolePermissions'
        ? 'role-permissions'
        : k === 'Reports'
          ? 'reports'
          : k === 'CallingTracker'
            ? 'report'
            : k === 'AttendanceReport'
              ? 'report'
              : k === 'Reports'
                ? 'report'
                : 'list';
    this.reportType =
      k === 'CallingTracker'
        ? 'calling'
        : /DB /.test(this.role) && k === 'Reports'
          ? 'department'
          : 'attendance';
    this.notice = '';
    this.error = '';
    this.search = '';
    this.search2 = '';
    this.reportPage = 1;
    this.mobileMenu = false;
    this.openFor(k);
  }
  toggleSection(title: string) {
    this.openSection = this.openSection === title ? null : title;
  }
  openFor(k: string) {
    if (k === 'RolePermissions') {
      this.openSection = 'Permission Settings';
      return;
    }
    this.openSection =
      this.m.menuGroups.find(([title, keys]: any) => keys.includes(k))?.[0] || null;
  }
  groupIcon(title: string) {
    return (
      (
        {
          Clients: 'clients',
          Events: 'events',
          'DB Workspace': 'database',
          'Assets & Handover': 'assets',
          'Response Workspace': 'response',
          Registrations: 'registration',
          'Reports & Tracking': 'reports',
          'Manage Access': 'access',
          'Master Data': 'settings',
          'Permission Settings': 'access',
        } as any
      )[title] || 'item'
    );
  }
  itemIcon(k: string) {
    if (['Admin', 'Agents', 'Contacts', 'AudienceContacts'].includes(k)) return 'profile';
    if (['CallingTracker', 'AttendanceReport', 'Reports'].includes(k)) return 'reports';
    if (this.m.masters.includes(k)) return 'settings';
    return this.groupIcon(
      this.m.menuGroups.find(([title, keys]: any) => keys.includes(k))?.[0] || '',
    );
  }
  canExportList(k: string) {
    return (
      !(
        this.onlyCallingRole &&
        ['Calling', 'CallingAssign', 'Updates', 'AudienceContacts'].includes(k)
      ) && !(k === 'Sample' && this.effectiveAccess.permissions['samples'] !== 'M')
    );
  }
  exportReason(k: string) {
    return k === 'Sample'
      ? 'Sample downloads are not enabled for this role. Emails and phone numbers remain excluded.'
      : 'FRD M22: Telecallers cannot download or export contact lists.';
  }
  get legacyMenus() {
    return this.m.menuGroups
      .map(([title, keys]: any) => ({
        title,
        keys: keys.filter((k: string) => this.accessible(k)),
      }))
      .filter((g: any) => g.title !== 'Notifications' && g.keys.length);
  }
  tasks(k = this.key) {
    return this.flowKeys
      .filter(
        (x: string) =>
          this.m.flows[x].entity === k && x !== 'UserRoleGrant' && x !== 'RolePermissions',
      )
      .map((key: string) => ({ key, title: this.m.flows[key].title }));
  }
  get createTasks() {
    return this.tasks().filter((task) => this.canCreate(task.key));
  }
  get primaryTask() {
    return this.key === 'Admin' && this.can('Admin')
      ? 'Admin'
      : this.tasks().find((t: any) => t.key !== 'RolePermissions')?.key || '';
  }
  actionLabel(k: string) {
    return (
      (
        {
          RoleBuilder: 'Create New Role',
          Clients: 'Create Client',
          Events: 'Create New Event',
          Admin: 'Create User',
          Contacts: 'Add Client Representative',
          Agents: 'Add Telecaller',
          AudienceContacts: 'Add Event Contact',
          Assignment: 'Assign Managers',
          RegistrationForm: 'Configure Registration Form',
          Extraction: 'Extract & Prepare Sample',
          Sample: 'Share Sample',
          Lots: 'Create Lot & Handover',
          Reports: 'Prepare Report',
          AttendanceCheckin: 'Check In Attendee',
        } as any
      )[k] ||
      this.m.flows[k]?.title ||
      'Create Record'
    );
  }
  fields(f: any) {
    return f.steps.flatMap((s: any) => s.fields);
  }
  requirementsFocus = false;
  openRequirements(candidate?: any) {
    if (this.effectiveAccess.permissions['client-requirements-log'] === 'N') {
      this.error = 'This role cannot view the client requirements log.';
      return;
    }
    const target =
      candidate?.source ||
      candidate ||
      this.scopedEvents.find((row) => row.values[0] === this.event) ||
      this.scopedEvents[0];
    if (!target || !this.scopedEvents.some((row) => row.id === target.id)) {
      this.error = 'Select an event you can access.';
      return;
    }
    this.nav('Events');
    this.viewRecord(target);
    this.requirementsFocus = true;
  }
  openTask(key: string, row: any = null, roleHydrated = false) {
    if (['Admin', 'UserRoleGrant'].includes(key) && this.userApi && !roleHydrated) {
      if (!this.can(key) || (!row && !this.canCreate(key))) { this.error = 'This role cannot perform this action.'; return; }
      if (!this.userRequestPending && !this.userSaving()) void this.prepareApiUser(key, row);
      return;
    }
    if (key === 'RoleBuilder' && this.roleApi && !roleHydrated) {
      if (this.roleRequestPending) return;
      void this.prepareApiRole(row);
      return;
    }
    if (key === 'Requirements') {
      this.openRequirements(row);
      return;
    }
    if (key === 'RoleBuilder') this.roleModuleExpanded = {};
    if (row?.locked) {
      this.error = 'The Platform Admin system role is locked.';
      return;
    }
    if (!this.can(key)) {
      this.error = 'This role cannot perform this action.';
      return;
    }
    if (!row && !this.canCreate(key)) {
      this.error = 'Platform Admin cannot create events.';
      return;
    }
    let f = copy(this.m.flows[key]);
    if (key === 'Events' && row) f.title = 'Update Event';

    if (key === 'Events' && this.eventEditor)
      for (const field of this.fields(f)) if (field.label === 'State') field.required = false;
    if (
      key === 'SampleFeedback' &&
      this.sessionRoles.length === 1 &&
      this.hasRole('Client Contact')
    )
      f.steps.forEach((s: any) => {
        if (s.label === 'Decision')
          s.fields = s.fields.filter((x: any) =>
            ['Overall decision', 'Row decision', 'Remarks'].includes(x.label),
          );
      });
    let values = Object.fromEntries(this.fields(f).map((x: any) => [x.label, copy(x.value)]));
    if (row?.details) Object.assign(values, copy(row.details));
    if (key === 'Clients')
      values['PIN Code'] = row?.details?.['PIN Code'] ?? row?.details?.['Postal code'] ?? '';
    if (key === 'Admin' && row) {
      values['Name'] = row.values[0];
      values['Roles'] = [...(row.details?.Roles || [])];
      values['Email'] = row.details?.Email || row.values[1];
      if (!values['First name'] || !row.details)
        values['First name'] = String(row.values[0]).split(' ')[0];
      if (!row.details) values['Display name'] = row.values[0];
    }
    if (key === 'Admin' && !row)
      for (const field of this.fields(f)) values[field.label] = field.multi ? [] : '';
    if (key === 'UserRoleGrant') {
      values['User'] = '';
      values['Email'] = '';
      values['Roles'] = [];
      values['Client'] = '';
      values['Event'] = '';
    }
    if (!row && ['Assignment', 'Agents', 'RegApproval', 'Clients', 'Events'].includes(key))
      for (const label of [
        'Managers',
        'Existing Telecaller',
        'Registrant',
        'Account Manager',
        'CS Managers',
        'Key Client Contacts',
      ])
        if (Object.hasOwn(values, label)) values[label] = Array.isArray(values[label]) ? [] : '';
    let grants = copy(row?.grants || []);
    if (
      !row &&
      [
        'RoleBuilder',
        'Admin',
        'Clients',
        'Events',
        'Agents',
        'AudienceContacts',
        'SessionAgenda',
      ].includes(key)
    ) {
      values[f.identity] = '';
      if (['Admin', 'AudienceContacts'].includes(key)) values['First name'] = '';
      if (key === 'Admin') values['Email'] = '';
    }
    if (key === 'RolePermissions') {
      values['Selected role'] = 'DB Manager';
      grants = copy(this.grants['DB Manager'] || ['dashboard.read', 'drf.read']);
    }
    this.wizard = {
      key,
      flow: f,
      row,
      values,
      grants,
      step: 0,
      visited: row ? f.steps.length - 1 : 0,
    };
    const draft = this.drafts[this.draftKey()];
    if (draft) {
      this.wizard = copy(draft);
      const stepLabel = draft.flow?.steps?.[draft.step]?.label;
      const visitedLabel = draft.flow?.steps?.[draft.visited]?.label;
      this.wizard.flow = f;
      if (key === 'Clients')
        this.wizard.values['PIN Code'] ??= this.wizard.values['Postal code'] ?? '';
      this.wizard.values.Name ||=
        this.wizard.values['Display name'] ||
        [this.wizard.values['First name'], this.wizard.values['Last name']]
          .filter(Boolean)
          .join(' ');
      for (const field of this.fields(f))
        if (this.wizard.values[field.label] === undefined)
          this.wizard.values[field.label] = copy(field.value);
      this.wizard.step = Math.min(this.wizard.step, f.steps.length - 1);
      this.wizard.visited = Math.min(this.wizard.visited, f.steps.length - 1);
      const stepIndex = f.steps.findIndex((step: any) => step.label === (key === 'RoleBuilder' && stepLabel === 'Can add' ? 'Permissions' : stepLabel));
      const visitedIndex = f.steps.findIndex((step: any) => step.label === (key === 'RoleBuilder' && visitedLabel === 'Can add' ? 'Permissions' : visitedLabel));
      if (stepIndex >= 0) this.wizard.step = stepIndex;
      if (visitedIndex >= 0) this.wizard.visited = Math.max(this.wizard.step, visitedIndex);
    }
    if (key === 'Clients') {
      const values = this.wizard.values;
      if (
        !Object.hasOwn(row?.details || {}, 'CS Manager details') &&
        !Object.hasOwn(draft?.values || {}, 'CS Manager details')
      ) {
        values['CS Manager details'] = this.legacyCsManagers(values);
      }
      this.wizard.values['Secondary contacts'] = (
        this.wizard.values['Secondary contacts'] || []
      ).map((contact: any) => {
        const { Phone, ...saved } = contact;
        return {
          ...saved,
          'Phone 1': saved['Phone 1'] ?? Phone ?? '',
          'Phone 2': saved['Phone 2'] ?? '',
          'Give Portal Access': saved['Give Portal Access'] ?? '',
        };
      });
    }
    if (key === 'RoleBuilder') {
      this.wizard.values['Module scopes'] =
        row && !draft
          ? normalizeRoleScopes(this.wizard.values['Module scopes'])
          : this.wizard.values['Module scopes'] || {};
      this.wizard.values['Contact details access'] = normalizePii(
        this.wizard.values['Contact details access'],
      );
      this.wizard.values['Role type'] ||= 'Internal';
      this.wizard.values['Can add'] ||= [];
      this.wizard.canAddAcknowledged = false;
      if (this.roleApi && !row && !draft)
        this.wizard.values['Feature permissions'] = Object.fromEntries(
          this.roleFeatures.map((feature) => [feature.id, 'N']),
        );
      if (row && !draft)
        this.wizard.values['Feature permissions'] = copy(
          this.roleApi
            ? row.details['Feature permissions']
            : this.accessForRoles([row.values[0]]).permissions,
        );
      if (!this.wizard.values['Feature permissions']) {
        const preview = permissionRoles([
          {
            id: 'initial',
            values: ['Initial preview'],
            grants: this.wizard.grants,
            details: this.wizard.values,
          },
        ]).find((role) => role.id === 'custom-initial');
        this.wizard.values['Feature permissions'] = copy(preview?.permissions || {});
      }
    }
    if (key === 'Events') {
      const v = this.wizard.values;
      if (!row && !draft) {
        v['City details'] = [nextEventCity()];
        v['Contact details'] = [];
        v['Executive details'] = [];
      } else {
        v['City details'] = loadEventCities(v);
        v['Contact details'] = v['Contact details']?.length
          ? v['Contact details']
          : (v['Key Client Contacts'] || []).map((name: string) => {
              const contact = this.clientContacts(v.Client).find((person) => person.name === name);
              return {
                ...blankPerson(),
                name,
                email: contact?.email || '',
                portalAccess: v['Client contact portal access'] === 'Disabled' ? 'No' : 'Yes',
              };
            });
        v['Executive details'] = v['Executive details']?.length
          ? v['Executive details']
          : (v['Event Executives'] || []).map((name: string) => ({ ...blankPerson(), name }));
      }
      v['Target Audience'] = [v['Target Audience']].flat().filter(Boolean);
      this.configureEventCities();
    }
    this.normaliseSelections();
    this.view = 'form';
    this.key = f.entity;
    this.error = '';
    this.notice = draft ? 'Draft restored.' : '';
    this.permissionQuery = '';
    this.mobileMenu = false;
    this.openFor(f.entity);
    if (key === 'RolePermissions') this.openSection = 'Permission Settings';
  }
  draftKey() {
    const w = this.wizard;
    return this.role + '|' + w.key + '|' + (w.row?.id || 'new');
  }
  get step() {
    return this.wizard?.flow.steps[this.wizard.step];
  }
  get identity() {
    return (
      this.wizard?.values[this.wizard.flow.identity] ||
      this.wizard?.values.Event ||
      'Name not entered'
    );
  }
  setField(f: any, value: any) {
    const w = this.wizard;
    if (!w) return;
    if (w.key === 'RoleBuilder' && f.label === 'Role type' && this.roleTypeLocked) return;
    w.values[f.label] = value;
    if (w.key === 'RoleBuilder') {
      w.canAddAcknowledged = false;
      if (f.label === 'Role type')
        for (const feature of this.roleFeatures) {
          const options = this.roleFeatureOptions(feature);
          const current = w.values['Feature permissions']?.[feature.id] || 'N';
          if (!options.includes(current))
            this.setRoleFeature(feature.id, options[options.length - 1] as 'N' | 'V' | 'M');
        }
    }
    if (w.key === 'Events' && ['Event Type', 'City'].includes(f.label)) this.configureEventCities();
    if (['Admin', 'UserRoleGrant'].includes(w.key)) {
      if (f.label === 'Roles' && !this.hasAssignedUserScope([value].flat().filter(Boolean))) {
        w.values.Client = '';
        w.values.Event = [];
        w.values.City = [];
      }
      if (f.label === 'Client' || (f.label === 'Roles' && !w.values.Client)) w.values.Event = [];
      if (['Roles', 'Client', 'Event'].includes(f.label)) w.values.City = [];
    }
    if (w.key === 'Admin' && f.label === 'Email' && !w.row) {
      const existing = this.userRow(String(value).trim().toLowerCase());
      if (existing) {
        w.values.Name = existing.values[0];
        w.values.Roles = [
          ...new Set([...(existing.details?.Roles || []), ...(w.values.Roles || [])]),
        ];
        this.notice = 'This email already exists. Access will be added to the same login.';
      }
    }
    if (w.key === 'UserRoleGrant' && f.label === 'User') {
      const user = this.userRow(value);
      w.values.Email = user?.values[1] || '';
      w.values.Roles = user?.details?.Roles || [];
    }
    if (
      f.label === 'Client' &&
      ['RegistrationForm', 'UserRoleGrant', 'Admin', 'Events'].includes(w.key)
    ) {
      if (Object.hasOwn(w.values, 'Event')) w.values.Event = '';
      if (w.key === 'Events') {
        w.values['Key Client Contacts'] = [];
        w.values['Contact details'] = [];
      }
    }
    if (f.label === 'Manager role') w.values.Managers = [];
    if (w.key === 'Agents' && f.label === 'Existing Telecaller' && value !== 'Create new') {
      const agent = this.rows.Agents.find((row: any) => row.values[1] === value);
      if (agent)
        Object.assign(w.values, agent.details || {}, {
          Name: agent.values[0],
          Email: agent.values[1],
          'Agent ID': agent.values[2],
        });
    }
    if (
      ['First name', 'Last name'].includes(f.label) &&
      ['Admin', 'AudienceContacts'].includes(w.key)
    )
      w.values['Display name'] = [w.values['First name'], w.values['Last name']]
        .filter(Boolean)
        .join(' ');
    if (f.label === 'Role Name' && !w.row)
      w.values['Role Code'] = value.toUpperCase().replace(/[^A-Z0-9]+/g, '_');
    this.clearLocationChildren(f.label, w.values, this.fields(w.flow));
    if (w.key === 'Events' && ['Country', 'State'].includes(f.label)) this.configureEventCities();
    if (f.label === 'Selected role') w.grants = copy(this.grants[value] || []);
    if (f.label === 'Wishlist targeted')
      w.values.Approach = value === 'No' ? 'Criteria-based only' : 'Wishlist only';
    if (f.label === 'User type')
      w.values['Authentication method'] =
        value === 'Shobiz / Tootl' ? 'Shobiz SSO' : 'Email & Password';
    if (f.label === 'Registration reference' && w.key === 'AttendanceCheckin') {
      const r = this.regs.find((x) => x.id === value || x.checkinToken === value);
      if (r) {
        w.values['Registration reference'] = r.id;
        w.values.Attendee = r.name;
        w.values['Approval status'] = r.approval;
        w.values['Confirmation status'] = r.confirmation;
        w.values['Attendance status'] = r.attendance;
      }
    }
  }
  userRow(email: string) {
    return this.rows.Admin.find((row: any) => row.values[1] === email);
  }
  roleOptions() {
    if (this.wizard?.key !== 'Admin' && this.wizard?.key !== 'UserRoleGrant')
      return this.allRoleOptions();
    const allowed = this.effectiveAccess.canAdd.map(canonicalRole);
    const existing =
      this.wizard?.row ||
      this.userRow(
        String(this.wizard?.values.Email || '')
          .trim()
          .toLowerCase(),
      );
    const choices = this.userApi ? [...new Set<string>([...this.allRoleOptions(), ...(existing?.details?.Roles || [])])] : this.allRoleOptions();
    return choices.filter(
      (role) => allowed.includes(canonicalRole(role)) || existing?.details?.Roles?.includes(role),
    );
  }
  userRoleLocked(role: string): boolean {
    return !!this.userApi && hasPlatformAdmin([role]);
  }
  optionLabel(f: any, value: string) {
    if (f.label === 'User') return (this.userRow(value)?.values[0] || value) + ' (' + value + ')';
    if (f.label === 'Registrant')
      return (this.regs.find((row) => row.id === value)?.name || value) + ' (' + value + ')';
    if (f.label === 'Existing Telecaller' && value !== 'Create new')
      return this.rows.Agents.find((row: any) => row.values[1] === value)?.values[0] || value;
    return ['Roles', 'Selected role'].includes(f.label) ? this.labelRole(value) : value;
  }
  usersWithRole(role: string) {
    return [
      ...this.rows.Admin.filter(
        (row: any) =>
          row.values[4] === 'Active' && (row.details?.Roles || [row.values[2]]).includes(role),
      ).map((row: any) => row.values[0]),
      ...this.auth.users
        .filter((user) => user.roles.includes(role) && !this.userRow(user.email))
        .map((user) => user.name),
    ];
  }
  options(f: any): string[] {
    let choices = f.options || [];
    const { key, values } = this.wizard;
    const active = (entity: string) =>
      this.rows[entity].filter((row: any) => row.values[4] === 'Active');
    if (
      this.isLocation(f.label) &&
      !(['Admin', 'UserRoleGrant'].includes(key) && f.label === 'City')
    )
      return this.locationOptions(f.label, values);
    const master: any = {
      Industry: ['Industries', 'Industry name'],
      Segment: ['Segments', 'Segment name'],
      Department: ['Departments', 'Department name'],
      'Profile Level': ['ProfileLevels', 'Profile level name'],
    };
    if (master[f.label]) {
      const [entity, label] = master[f.label];
      choices = active(entity).map((row: any) => row.details[label]);
    }
    switch (f.label) {
      case 'User':
        if (key === 'UserRoleGrant') choices = this.rows.Admin.map((row: any) => row.values[1]);
        break;
      case 'Roles':
      case 'Selected role':
        choices = this.roleOptions();
        break;
      case 'Account Manager':
        choices = this.usersWithRole('Account Manager');
        break;
      case 'CS Managers':
        choices = this.usersWithRole('Client Servicing Manager');
        break;
      case 'Managers':
        choices = this.usersWithRole(values['Manager role']);
        break;
      case 'Key Client Contacts':
        choices = this.rows.Contacts.filter(
          (row: any) =>
            (row.details?.Client || row.values[3]) === values['Client'] &&
            row.values[4] === 'Active',
        ).map((row: any) => row.values[0]);
        break;
      case 'Existing Telecaller':
        choices = ['Create new', ...active('Agents').map((row: any) => row.values[1])];
        break;
      case 'Registrant':
        if (key === 'RegApproval')
          choices = this.regs
            .filter((row) => row.event === this.event && row.registered)
            .map((row) => row.id);
        break;
      case 'Client':
      case 'Company':
        if (f.options?.length) choices = this.rows.Clients.map((row: any) => row.values[0]);
        break;
      case 'Event':
        if (f.options?.length)
          choices = [
            ...(key === 'RegistrationForm' ? ['Client default'] : []),
            ...this.scopedEvents
              .filter(
                (row) =>
                  !['RegistrationForm', 'UserRoleGrant', 'Admin'].includes(key) ||
                  !values['Client'] ||
                  row.details?.Client === values['Client'],
              )
              .map((row) => row.values[0]),
          ];
        break;
    }
    if (['Admin', 'UserRoleGrant'].includes(key) && f.label === 'City') {
      const selected = [values.Event].flat().filter(Boolean);
      choices = [
        ...new Set(
          this.scopedEvents
            .filter(
              (row) =>
                (!values.Client || row.details?.Client === values.Client) &&
                (!selected.length || selected.includes(row.values[0])),
            )
            .flatMap((row) => this.recordCities(row)),
        ),
      ];
    }
    if (f.label === 'Key Client Contacts')
      choices = [...choices, ...this.clientContacts(values.Client).map((contact) => contact.name)];
    if (
      key === 'Clients' &&
      this.wizard.row &&
      ['Account Manager', 'CS Managers'].includes(f.label)
    )
      choices = [...choices, ...[this.wizard.row.details?.[f.label]].flat().filter(Boolean)];
    return [...new Set<string>(choices.filter(Boolean))];
  }
  isLocation(label: string) {
    return ['Country', 'State', 'District', 'City', 'Assigned cities'].includes(label);
  }

  locationOptions(label: string, values: any): string[] {
    const active = (key: string) => this.rows[key].filter((row: any) => row.values[4] === 'Active');
    const inCountry = (row: any) => row.details.Country === values.Country;
    const inState = (row: any) =>
      inCountry(row) &&
      (row.details.State === values.State ||
        (!values.State && this.wizard?.key === 'Events' && this.eventEditor));
    const districts = [values.District].flat().filter(Boolean);
    const sources: Record<string, () => any[]> = {
      Country: () => active('Countries').map((row: any) => row.details['Country name']),
      State: () =>
        active('States')
          .filter(inCountry)
          .map((row: any) => row.details['State name']),
      District: () =>
        active('Districts')
          .filter(inState)
          .map((row: any) => row.details['District name']),
      City: () =>
        active('Cities')
          .filter(inState)
          .filter((row: any) => !districts.length || districts.includes(row.details.District))
          .map((row: any) => row.details['City name']),
    };
    return [...new Set(sources[label === 'Assigned cities' ? 'City' : label]().filter(Boolean))];
  }

  clearLocationChildren(label: string, values: any, fields: any[] = []) {
    const children: Record<string, string[]> = {
      Country: ['State', 'District', 'City', 'Assigned cities'],
      State: ['District', 'City', 'Assigned cities'],
      District: ['City', 'Assigned cities'],
    };
    for (const child of children[label] || []) {
      if (!Object.hasOwn(values, child)) continue;
      values[child] = fields.find((field) => field.label === child)?.multi ? [] : '';
    }
  }

  normaliseSelections() {
    const { flow, values } = this.wizard;
    for (const field of this.fields(flow)) {
      if (!field.options?.length) continue;
      const value = values[field.label];
      if (field.multi) values[field.label] = [value].flat().filter(Boolean);
      else if (Array.isArray(value)) values[field.label] = value[0] || '';
    }
  }

  optionHint(field: any) {
    if (field.label === 'State' && !this.wizard.values.Country) return 'Select a country first.';
    if (
      this.isLocation(field.label) &&
      !['Country', 'State'].includes(field.label) &&
      !this.wizard.values.State
    )
      return 'Select a state first.';
    return 'No options are available for this selection. Check the parent selection or add an active master record.';
  }
  locked(f: any) {
    const w = this.wizard;
    if (w.key === 'RoleBuilder' && f.label === 'Role type') return this.roleTypeLocked;
    return (
      (['Admin', 'UserRoleGrant'].includes(w.key) &&
        f.label === 'Email' &&
        (w.key === 'UserRoleGrant' || !!w.row)) ||
      (w.key === 'Calling' && this.step.label === 'Contact') ||
      (w.key === 'DRF' && ['Event', 'Country', 'State', 'City', 'Venue'].includes(f.label)) ||
      (w.key === 'Events' && w.row && f.label === 'Client') ||
      (w.key === 'AudienceContacts' &&
        [
          'Registration status',
          'Approval status',
          'Confirmation status',
          'Attendance status',
        ].includes(f.label))
    );
  }
  isTextarea(f: any) {
    return /remark|description|brief|instruction|consent text/i.test(f.label);
  }
  valid() {
    this.invalidField = '';
    for (const f of this.step.fields.filter((field: any) => this.fieldVisible(field))) {
      this.invalidField = f.label;
      const v = this.wizard.values[f.label];
      if (
        this.wizard.key === 'Clients' &&
        f.label === 'Give Portal Access' &&
        !['Yes', 'No'].includes(v)
      ) {
        this.error = 'Choose Yes or No for Give Portal Access.';
        return false;
      }
      if (f.kind === 'modulescopes' && !validRoleScopes(v)) {
        this.error = 'Choose All, Assigned or Own for every module scope.';
        return false;
      }
      if (
        f.required &&
        (!v || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.length))
      ) {
        this.error = f.label + ' is required.';
        return false;
      }
      if (
        f.options?.length &&
        [
          'User',
          'Roles',
          'Selected role',
          'Registrant',
          'Managers',
          'Existing Telecaller',
          'Event',
          'Key Client Contacts',
          'Account Manager',
          'CS Managers',
          'Country',
          'State',
          'District',
          'City',
          'Assigned cities',
        ].includes(f.label) &&
        [v]
          .flat()
          .filter(Boolean)
          .some((value) => !this.options(f).includes(value))
      ) {
        this.error = 'Select a valid ' + f.label + ' for this location.';
        return false;
      }
      if (f.kind === 'email' && v && !/^[^ @]+@[^ @]+\.[^ @]+$/.test(v)) {
        this.error = 'Enter a valid ' + f.label + '.';
        return false;
      }
    }
    this.invalidField = '';
    if (
      this.wizard.key === 'Events' &&
      this.step.fields.some((field: any) => field.label === 'Event website')
    ) {
      const website = String(this.wizard.values['Event website'] || '').trim();
      if (website) {
        try {
          const url = new URL(website);
          if (!['https:', 'http:'].includes(url.protocol) || !url.hostname) throw new Error();
        } catch {
          this.invalidField = 'Event website';
          this.error = 'Enter a valid http or https Event website address.';
          return false;
        }
      }
    }
    if (this.wizard.key === 'Events') {
      for (const city of this.wizard.values['City details'] || []) {
        if (
          (city.start && city.end && city.start > city.end) ||
          (city.pax !== '' && (!Number.isFinite(Number(city.pax)) || Number(city.pax) < 0))
        ) {
          this.error = 'Check the dates and Pax for ' + city.city + '.';
          return false;
        }
      }
    }
    if (this.wizard.key === 'Events') {
      const values = this.wizard.values;
      const labels = this.step.fields.map((field: any) => field.label);
      if (labels.includes('City details')) {
        const error = eventCitiesError(
          values['City details'] || [],
          values['Event Type'] === 'Multi City',
        );
        if (error) {
          this.error = error;
          this.invalidField = 'City details';
          return false;
        }
      }
      if (
        labels.includes('Target Audience') &&
        values['Target Audience']?.includes('Others') &&
        !String(values['Other Target Audience'] || '').trim()
      ) {
        this.error = 'Specify the other target audience.';
        this.invalidField = 'Other Target Audience';
        return false;
      }
      if (labels.includes('Contact details')) {
        this.invalidField = 'Contact details';
        if (!values['Contact details']?.length) {
          this.error = 'Add at least one key client contact.';
          return false;
        }
        for (const label of ['Contact details', 'Executive details']) {
          this.invalidField = label;
          const seen = new Set<string>();
          for (const person of values[label] || []) {
            const email = String(person.email || '')
              .trim()
              .toLowerCase();
            if (label === 'Executive details' && seen.has(email)) {
              this.error = 'This executive has already been added to the event.';
              return false;
            }
            if (!person.name?.trim() || !/^[^ @]+@[^ @]+\.[^ @]+$/.test(email) || seen.has(email)) {
              this.error =
                'Enter a name and unique valid email for every ' +
                (label === 'Contact details' ? 'contact.' : 'executive.');
              return false;
            }
            seen.add(email);
            if (label === 'Contact details' && !['Yes', 'No'].includes(person.portalAccess)) {
              this.error = 'Choose portal access for each contact.';
              return false;
            }
            if (
              (person.extra || []).some((info: any) => !info.label?.trim() || !info.value?.trim())
            ) {
              this.error = 'Complete or remove additional contact information.';
              return false;
            }
          }
        }
        this.invalidField = '';
      }
      if (
        labels.includes('Registration opens') &&
        values['Registration opens'] &&
        values['Registration closes'] &&
        values['Registration opens'] > values['Registration closes']
      ) {
        this.error = 'Registration closes must be on or after registration opens.';
        this.invalidField = 'Registration closes';
        return false;
      }
    }
    const v = this.wizard.values;
    if (
      v['Event Start Date'] &&
      v['Event End Date'] &&
      v['Event Start Date'] > v['Event End Date']
    ) {
      this.error = 'End date must be on or after start date.';
      this.invalidField = 'Event End Date';
      return false;
    }
    for (const field of this.step.fields.filter((f: any) =>
      ['contacts', 'managers'].includes(f.kind),
    ))
      for (const row of this.wizard.values[field.label] || []) {
        this.invalidField = field.label;
        if (this.wizard.key === 'Clients' && field.kind === 'contacts') {
          const index = this.wizard.values[field.label].indexOf(row) + 1;
          for (const label of ['Name', 'Phone 1']) {
            if (!String(row[label] || '').trim()) {
              this.error = 'Additional contact ' + index + ': ' + label + ' is required.';
              return false;
            }
          }
          if (!['Yes', 'No'].includes(row['Give Portal Access'])) {
            this.error =
              'Additional contact ' + index + ': choose Yes or No for Give Portal Access.';
            return false;
          }
          if (row.Email && !/^[^ @]+@[^ @]+\.[^ @]+$/.test(row.Email)) {
            this.error = 'Additional contact ' + index + ': enter a valid email.';
            return false;
          }
          continue;
        }
        if (!String(row.Name || '').trim() || !/^[^ @]+@[^ @]+\.[^ @]+$/.test(row.Email || '')) {
          this.error = 'Enter a name and valid email for every ' + field.label + ' entry.';
          return false;
        }
      }
    if (
      this.wizard.key === 'Clients' &&
      this.step.fields.some((field: any) => field.kind === 'managers')
    ) {
      const emails = (this.wizard.values['CS Manager details'] || []).map((person: any) =>
        String(person.Email).trim().toLowerCase(),
      );
      if (new Set(emails).size !== emails.length) {
        this.error = 'This CS Manager has already been added. Use a unique email for each manager.';
        this.invalidField = 'CS Manager details';
        return false;
      }
    }
    this.error = '';
    this.invalidField = '';
    return true;
  }
  next() {
    this.feedbackAttempt++;
    if (!this.valid()) return;
    this.wizard.step++;
    this.wizard.visited = Math.max(this.wizard.visited, this.wizard.step);
  }
  back() {
    this.wizard.step = Math.max(0, this.wizard.step - 1);
    this.error = '';
  }
  tab(i: number) {
    this.feedbackAttempt++;
    if (i > this.wizard.visited) return;
    if (i > this.wizard.step && !this.valid()) return;
    this.wizard.step = i;
    this.error = '';
  }
  saveDraft() {
    this.noticeAttempt++;
    this.drafts[this.draftKey()] = copy(this.wizard);
    this.persist();
    this.notice = 'Draft saved in this browser.';
  }
  cancel() {
    const k = this.wizard.flow.entity;
    this.wizard = null;
    this.view = 'list';
    this.key = k;
    this.error = '';
    this.notice = 'Returned to list. Saved drafts remain available.';
  }
  save() {
    if (this.roleRequestPending || this.userRequestPending || this.userSaving()) return;
    this.feedbackAttempt++;
    const w = this.wizard;
    if (w?.values.Email) w.values.Email = String(w.values.Email).trim().toLowerCase();
    if (w?.values.Name) w.values.Name = String(w.values.Name).trim();
    if (!w || !this.can(w.key) || (!w.row && !this.canCreate(w.key)) || w.row?.locked) {
      this.error = 'This record cannot be changed.';
      return;
    }
    for (let i = 0; i < w.flow.steps.length; i++) {
      w.step = i;
      if (!this.valid()) return;
    }
    if (w.key === 'RolePermissions') {
      this.grants[w.values['Selected role']] = copy(w.grants);
      this.notice = 'Permissions saved for ' + w.values['Selected role'];
      this.wizard = null;
      this.view = 'list';
      this.persist();
      return;
    }
    let reg: any;
    if (w.key === 'AttendanceCheckin') {
      reg = this.regs.find((r) => r.id === w.values['Registration reference']);
      if (!reg || reg.approval !== 'Approved') {
        this.error =
          'An approved registration is required before check-in. Walk-ins must register and satisfy the event policy first.';
        return;
      }
    }
    if (w.key === 'UserRoleGrant') {
      if (this.userApi) { void this.saveApiUser(); return; }
      const user = this.userRow(w.values.User);
      if (!user || user.values[1] !== w.values.Email) {
        this.error = 'Select a saved user.';
        return;
      }
      Object.assign((user.details ??= {}), {
        'Authentication method': w.values['Authentication method'],
        Roles: copy(w.values.Roles),
        'Access assignment': copy(w.values),
      });
      user.values[2] = w.values.Roles.map((role: string) => this.labelRole(role)).join(', ');
      user.values[3] = w.values.Event || w.values.Client || 'Platform';
      user.values[4] = 'Active';
      this.auth.upsertDemoUser(
        user.values[1],
        user.values[0],
        w.values.Roles,
        w.values['Authentication method'],
      );
      delete this.drafts[this.draftKey()];
      this.wizard = null;
      this.view = 'list';
      this.notice = 'Access saved for ' + user.values[0];
      this.persist();
      return;
    }
    if (w.key === 'RoleBuilder') {
      if (!validRoleScopes(w.values['Module scopes'])) {
        this.error = 'Choose All, Assigned or Own for every module scope.';
        return;
      }
      if (
        this.roleFeatures.some(
          (feature) =>
            !this.roleFeatureOptions(feature).includes(
              w.values['Feature permissions']?.[feature.id] || 'N',
            ),
        )
      ) {
        this.error = 'Choose a valid feature permission.';
        return;
      }
      if (!['Internal', 'Client'].includes(w.values['Role type'])) {
        this.error = 'Choose Internal or Client role type.';
        return;
      }
      if (
        this.roleTypeLocked &&
        w.values['Role type'] !== (w.row.details?.['Role type'] || 'Internal')
      ) {
        this.error = 'Role type is locked because users hold this role.';
        return;
      }
      if (
        PII_MODULES.some(
          (module) =>
            !['No PII', 'With PII'].includes(w.values['Contact details access']?.[module]),
        )
      ) {
        this.error = 'Choose contact details access for every module.';
        return;
      }
      if (
        !Array.isArray(w.values['Can add']) ||
        w.values['Can add'].some((name: string) => !this.allRoleOptions().includes(name))
      ) {
        this.error = 'Choose valid roles in Can add.';
        return;
      }
      if (this.canAddWarning.length && !w.canAddAcknowledged) {
        w.canAddWarningPending = true;
        w.step = w.flow.steps.length - 1;
        return;
      }
      w.values['Role Name'] = String(w.values['Role Name']).trim();
      if (['platform admin', 'super user'].includes(w.values['Role Name'].toLowerCase())) {
        this.error = 'The Platform Admin system role is reserved.';
        return;
      }
    }
    const snapshot = this.reviewSnapshot();
    if (
      w.key === 'RoleBuilder' &&
      ((!this.roleApi &&
        this.m.roles.some(
          (role: string) => role.toLowerCase() === w.values['Role Name'].toLowerCase(),
        )) ||
        this.rows.RoleBuilder.some(
          (r: any) =>
            r.id !== w.row?.id &&
            String(r.values[0]).trim().toLowerCase() ===
              String(w.values['Role Name']).trim().toLowerCase(),
        ))
    ) {
      this.error = 'A role with this name already exists.';
      return;
    }
    const previousRole = w.key === 'RoleBuilder' ? w.row?.values[0] : null;
    if (w.key === 'RoleBuilder' && this.roleApi) {
      void this.saveApiRole();
      return;
    }
    if (w.key === 'Admin') {
      this.saveReviewedUser();
      return;
    }
    if (
      w.key === 'RegApproval' &&
      !['Approved', 'Rejected', 'Declined', 'Pending', 'On Hold'].includes(
        w.values.Decision || w.values.Outcome,
      )
    ) {
      this.error = 'Select an approval decision.';
      return;
    }
    const registration =
      w.key === 'RegApproval'
        ? this.regs.find(
            (r) => r.id === w.values.Registrant && r.event === this.event && r.registered,
          )
        : null;
    if (w.key === 'RegApproval' && !registration) {
      this.error = 'Select a saved registration for this event.';
      return;
    }
    const existingAgent =
      w.key === 'Agents'
        ? this.rows.Agents.find(
            (candidate: any) => candidate.values[1] === w.values['Existing Telecaller'],
          )
        : null;
    const k = w.flow.entity,
      e = this.m.entities[k],
      row = w.row ||
        existingAgent || {
          id: k + '-' + Date.now(),
          values: copy(e.seed[0].values),
          created: new Date().toISOString(),
          history: [],
        };
    if (w.key === 'Events') {
      Object.assign(w.values, eventRollup(w.values['City details']));
      w.values['Key Client Contacts'] = w.values['Contact details'].map(
        (person: any) => person.name,
      );
      w.values['Event Executives'] = w.values['Executive details'].map(
        (person: any) => person.name,
      );
      if (!w.values['Target Audience'].includes('Others')) w.values['Other Target Audience'] = '';
    }
    if (w.key === 'Clients') {
      const accounts = new Set(this.csManagerAccounts.map((person) => person.Email.toLowerCase()));
      const managers = w.values['CS Manager details'] || [];
      for (const person of managers) {
        person.Name = String(person.Name).trim();
        person.Email = String(person.Email).trim().toLowerCase();
      }
      w.values['CS Managers'] = managers
        .filter((person: any) => accounts.has(person.Email))
        .map((person: any) => person.Name);
      w.values['Additional CS Managers'] = managers.filter(
        (person: any) => !accounts.has(person.Email),
      );
    }
    const savedValues = copy(w.values);
    const protectedModule = entityPiiModule(w.key);
    if (protectedModule && !this.canViewPii(protectedModule))
      for (const label of Object.keys(savedValues))
        if (isPiiField(label)) delete savedValues[label];
    row.details = { ...row.details, ...savedValues };
    if (w.key === 'Events' && !w.row) {
      const remarks = String(w.values.Remarks || '').trim();
      const log: EventRequirementEntry[] = remarks
        ? [
            {
              remarks,
              author: this.auth.session?.name || this.auth.session?.email || this.roleName,
              at: row.created,
              city: '',
              files: [],
            },
          ]
        : [];
      row.details['Client Requirements Log'] = log;
    }
    if (w.key === 'Clients') row.details['Postal code'] = w.values['PIN Code'];
    if (w.key === 'Events')
      for (const key of [
        'Country',
        'State',
        'Venue',
        'DB Required',
        'Response Required',
        'Onsite Check-in Required',
        'Client contact portal access',
      ])
        delete row.details[key];
    row.flow = w.key;
    row.values[0] = String(w.values[w.flow.identity] || row.values[0]);
    if (!w.row)
      row.values[4] =
        ['Admin', 'Clients', 'Agents', 'Senders'].includes(k) || this.m.masters.includes(k)
          ? 'Active'
          : 'Draft';
    if (w.key === 'RoleBuilder') {
      this.featurePermissionValues['custom-' + row.id] = copy(w.values['Feature permissions']);
      row.grants = copy(w.grants);
      row.details['Granted permissions'] = copy(w.grants);
      row.values = [
        w.values['Role Name'],
        w.values.Description,
        w.grants.length + ' granted',
        roleScopeSummary(w.values['Module scopes']),
        'Active',
      ];
      this.grants[w.values['Role Name']] = copy(w.grants);
      if (previousRole && previousRole !== row.values[0]) {
        const rename = (values: string[]) =>
          values.map((role) => (role === previousRole ? row.values[0] : role));
        for (const user of this.rows.Admin) {
          if (Array.isArray(user.details?.Roles)) user.details.Roles = rename(user.details.Roles);
          if (Array.isArray(user.details?.['Access assignment']?.Roles))
            user.details['Access assignment'].Roles = rename(
              user.details['Access assignment'].Roles,
            );
          user.values[2] = this.roleLabels(user.details?.Roles || []);
        }
        for (const role of this.rows.RoleBuilder)
          if (Array.isArray(role.details?.['Can add']))
            role.details['Can add'] = rename(role.details['Can add']);
        for (const draft of Object.values(this.drafts) as any[]) {
          if (Array.isArray(draft.values?.Roles)) draft.values.Roles = rename(draft.values.Roles);
          if (Array.isArray(draft.values?.['Can add']))
            draft.values['Can add'] = rename(draft.values['Can add']);
        }
        delete this.grants[previousRole];
      }
    }
    const cityColumn = e.columns.indexOf('City');
    if (cityColumn >= 0 && !this.m.masters.includes(k) && Object.hasOwn(w.values, 'City')) {
      row.values[cityColumn] = [w.values.City].flat().filter(Boolean).join(', ');
    }
    if (w.key === 'Admin') {
      const roles = row.details.Roles || [];
      row.values = [
        w.values['Display name'] ||
          [w.values['First name'], w.values['Last name']].filter(Boolean).join(' '),
        String(w.values.Email).trim().toLowerCase(),
        roles.map((role: string) => this.labelRole(role)).join(', '),
        row.details['Access assignment']?.Event || w.values.Client || '',
        roles.length ? 'Active' : 'Pending',
      ];
    }
    if (w.key === 'Events')
      row.values = [
        w.values['Event Name'],
        w.values.Client,
        [w.values.City].flat().filter(Boolean).join(', '),
        w.values.Stage,
        w.values['Event Status'] || 'Upcoming',
      ];
    if (w.key === 'Events') {
      this.syncEventDrfs(row);
      for (const person of w.values['Contact details']) {
        const email = person.email.trim().toLowerCase();
        let contact = this.rows.Contacts.find(
          (record: any) =>
            (record.details?.Client || record.values[3]) === w.values.Client &&
            String(record.details?.Email || record.values[1]).toLowerCase() === email,
        );
        if (!contact) {
          contact = {
            id: 'Contacts-' + crypto.randomUUID(),
            flow: 'Contacts',
            history: [],
            created: new Date().toISOString(),
          };
          this.rows.Contacts.unshift(contact);
        }
        contact.values = [person.name.trim(), email, person.designation, w.values.Client, 'Active'];
        contact.details = {
          ...contact.details,
          Name: person.name.trim(),
          Email: email,
          Designation: person.designation,
          Client: w.values.Client,
          'Phone 1': person.phone1,
          'Phone 2': person.phone2,
          'Additional contact info': copy(person.extra),
        };
      }
    }
    if (w.key === 'Contacts')
      row.values = [
        w.values.Name,
        w.values.Email || '',
        w.values.Designation || '',
        w.values.Client,
        'Active',
      ];
    if (w.key === 'Agents')
      row.values = [
        w.values.Name,
        w.values.Email,
        w.values['Agent ID'],
        w.values.City,
        w.values['Account status'] || 'Active',
      ];
    if (w.key === 'RegistrationForm')
      this.configs[w.values.Client + '|' + w.values.Event] = {
        rules: copy(w.values['Field rules']),
        path: w.values['Public registration path'],
        status: w.values['Form status'],
        message: w.values['Thank-you message'],
        logo: w.values['Client logo preview'],
        banner: w.values['Banner preview'],
        consent: w.values['Consent text'],
      };
    if (w.key === 'RegApproval') {
      const r = registration;
      if (r) {
        r.approval = w.values.Decision || w.values.Outcome || r.approval;
        if (['Approved', 'Declined', 'Rejected'].includes(r.approval)) {
          r.decidedAt = new Date().toISOString();
          r.decidedBy = w.values.Approver || this.auth.session?.name;
          r.clientApprover =
            w.values.Approver ||
            (this.sessionRoles.length === 1 && this.hasRole('Client Contact')
              ? this.auth.session?.name
              : '');
        }
      }
    }
    this.notice = (w.row ? 'Updated' : 'Saved') + ' successfully: ' + row.values[0];
    if (reg) {
      if (reg.attendance === 'Checked in')
        this.notice =
          'Already checked in at ' + reg.checkinAt + '. No duplicate attendance created.';
      else {
        reg.attendance = 'Checked in';
        reg.checkinAt = new Date().toISOString();
        this.notice = 'Check-in recorded for ' + reg.name;
      }
    }
    row.history.push({
      Action: w.row ? 'Updated' : 'Created',
      User: this.roleName,
      Date: new Date().toISOString(),
    });
    if (!w.row && !existingAgent) this.rows[k].unshift(row);
    if (w.key === 'Clients' && (w.values['Additional CS Managers'] || []).length) {
      for (const person of w.values['Additional CS Managers'])
        this.preparedNotifications.unshift({
          id: crypto.randomUUID(),
          clientId: row.id,
          name: person.Name,
          email: person.Email,
          status: 'Prepared locally - not sent',
          created: new Date().toISOString(),
        });
      this.notice = 'Client saved. CS Manager notifications prepared locally - not sent.';
    }
    delete this.drafts[this.draftKey()];
    if (
      !this.commitReview(snapshot, () => {
        if (previousRole && previousRole !== row.values[0])
          this.auth.renameRole(previousRole, row.values[0]);
      })
    )
      return;
    if (previousRole && previousRole !== row.values[0] && this.sessionRoles.includes(previousRole))
      this.auth.logout();
    this.wizard = null;
    this.view = 'list';
    this.key = k;
  }
  get scopedEvents(): any[] {
    if (this.effectiveAccess.scopes['Events'] === 'All') return this.rows.Events;
    const email = this.auth.session?.email;
    const user = this.userRow(email || '');
    const assignment = user?.details?.['Access assignment'] || {};
    const assigned = [assignment.Event].flat().filter(Boolean);
    const clients = [assignment.Client].flat().filter(Boolean);
    let executives: any = {};
    try {
      executives = JSON.parse(localStorage.getItem('ngage-event-dashboard') || '{}');
    } catch {}
    return this.rows.Events.filter(
      (row: any) =>
        assigned.includes(row.values[0]) ||
        clients.includes(row.details?.Client) ||
        executives[row.id]?.executives?.some((person: any) => person.email === email) ||
        (this.hasRole('Client Contact') &&
          email === 'clientcontact@demo.local' &&
          row.details?.Client === 'Northstar Technologies') ||
        (this.hasRole('Event Executive') && email === 'eventexecutive@demo.local'),
    );
  }
  get listRows() {
    let rows =
      this.key === 'Events'
        ? this.scopedEvents.filter(
            (r: any) =>
              (!this.eventClientFilter || r.details?.Client === this.eventClientFilter) &&
              (!this.eventStageFilter || r.values[3] === this.eventStageFilter),
          )
        : this.key === 'RoleBuilder' && this.roleApi?.loadPage ? this.roleListRecords : this.rows[this.key];
    if (this.key === 'Events' && this.eventDateSort)
      rows = [...rows].sort((a: any, b: any) =>
        String(a.details?.['Event Start Date'] || '').localeCompare(
          String(b.details?.['Event Start Date'] || ''),
        ),
      );
    return (rows || []).map((r: any) => {
      let values = r.values;
      if (this.key === 'Clients')
        values = [
          r.details?.['Known as'] || r.values[0],
          r.details?.['Company Name'] || r.values[0],
          r.details?.['Account Manager'] || r.values[2],
          r.values[3],
          r.values[4],
          r.details?.['Primary Contact'] || '',
          [
            ...(r.details?.['CS Managers'] || []),
            ...(r.details?.['Additional CS Managers'] || []).map((manager: any) => manager.Name),
          ].join(', '),
          'View events',
        ];
      if (this.key === 'Admin')
        values = [
          r.values[0],
          this.maskEmail(r.values[1]),
          (r.details?.Roles || []).map((role: string) => this.labelRole(role)).join(', '),
          this.userScope(r),
          r.values[4],
          r.addedByLabel || r.addedBy || 'Not recorded',
        ];
      if (this.key === 'Events')
        values = [
          ...r.values.slice(0, 2),
          this.recordCities(r).length > 1
            ? this.recordCities(r).length + ' cities'
            : this.recordCities(r)[0] || '',
          ...r.values.slice(3, 5),
          r.details?.['Event Start Date'] || '',
          (r.details?.['Key Client Contacts'] || []).join(', '),
          'View DRF',
          'View assets',
        ];
      return {
        ...this.projectRecord({ ...r, values }, this.key),
        source: r,
        cities: this.recordCities(r),
        cityDetails: this.eventCityListDetails(r),
        lastAdmin:
          this.key === 'Admin' &&
          r.values[4] === 'Active' &&
          hasPlatformAdmin(r.details?.Roles || []) &&
          this.lastActiveAdmin,
      };
    });
  }
  viewRecord(row: any, roleHydrated = false) {
    row = row.source || row;
    if (this.key === 'Admin' && this.userApi && !roleHydrated) {
      if (!this.userRequestPending && !this.userSaving()) void this.loadApiUserDetail(row);
      return;
    }
    if (this.key === 'RoleBuilder' && this.roleApi && !roleHydrated) {
      if (!this.roleRequestPending) void this.loadApiRoleDetail(row);
      return;
    }
    this.requirementsFocus = false;
    if (this.key === 'Events' && !this.scopedEvents.includes(row)) return;
    if (this.key === 'Events') this.event = row.values[0];
    this.selected = this.projectRecord(row, this.key);
    this.wizard = null;
    this.view = 'detail';
  }
  editRecord(row: any) {
    row = row.source || row;
    if (row.locked) {
      this.error = 'The Platform Admin system role is locked.';
      return;
    }
    const tasks = this.tasks();
    const k =
      this.key === 'Admin' && this.can('Admin')
        ? 'Admin'
        : tasks.find((t: any) => t.key === row.flow)?.key || tasks[0]?.key;
    if (k) this.openTask(k, row);
  }
  remove(row: any) {
    if (this.roleRequestPending) return;
    row = row.source || row;
    if (row.locked) return;
    if (!['Draft', 'New'].includes(row.values[4]) || !this.tasks().length) return;
    if (!confirm('Delete this unsubmitted draft?')) return;
    if (this.key === 'RoleBuilder' && this.roleApi) {
      void this.deleteApiRole(row);
      return;
    }
    this.rows[this.key] = this.rows[this.key].filter((r: any) => r.id !== row.id);
    this.persist();
    this.notice = 'Draft deleted; submitted history is retained.';
  }
  toggle(row: any) {
    row = row.source || row;
    if (
      !this.accessible(this.key) ||
      !this.m.masters.includes(this.key) ||
      !this.rows[this.key].includes(row)
    )
      return;
    row.values[4] = row.values[4] === 'Active' ? 'Inactive' : 'Active';
    this.persist();
    this.notice = 'Master status updated.';
  }
  get reviewSections() {
    const f = this.wizard?.flow || this.m.flows[this.selected?.flow];
    return (f?.steps || [])
      .filter((step: any) => step.label !== 'Review')
      .map((step: any) => ({
        ...step,
        fields: step.fields.filter((field: any) => this.fieldVisible(field)),
      }));
  }
  get reviewValues() {
    return this.wizard?.values || this.selected?.details || {};
  }
  value(f: any) {
    if (f.label === 'CS Manager details')
      return this.reviewValues[f.label] ?? this.legacyCsManagers(this.reviewValues);
    if (f.kind === 'modulescopes') return normalizeRoleScopes(this.reviewValues[f.label]);
    if (f.kind === 'piiaccess') return normalizePii(this.reviewValues[f.label]);
    const v = this.reviewValues[f.label];
    return v === undefined || v === null || v === '' ? 'Not provided' : v;
  }
  isRecordArray(v: any) {
    return Array.isArray(v) && v.length && typeof v[0] === 'object';
  }
  readonly moduleScopeRows = roleScopeRows;
  isArray(v: any) {
    return Array.isArray(v);
  }
  recordHeaders(v: any) {
    return v.length ? Object.keys(v[0]) : [];
  }
  recordRows(v: any) {
    return v.map((r: any) => Object.values(r));
  }
  historyRows() {
    return (this.selected?.history || []).map((x: any) => Object.values(x));
  }
  get rolePermissionOptions() {
    return this.m.permissions.filter(
      (p: any) => !['user.access.manage', 'role.manage', 'permission.assign'].includes(p.code),
    );
  }
  get permissionModules() {
    return [
      ...new Set(
        this.rolePermissionOptions
          .filter((p: any) =>
            (p.label + ' ' + p.module + ' ' + p.code)
              .toLowerCase()
              .includes(this.permissionQuery.toLowerCase()),
          )
          .map((p: any) => p.module),
      ),
    ];
  }
  modulePermissions(mod: any) {
    return this.rolePermissionOptions.filter(
      (p: any) =>
        p.module === mod &&
        (p.label + ' ' + p.code).toLowerCase().includes(this.permissionQuery.toLowerCase()),
    );
  }
  hasGrant(code: string) {
    return this.wizard.grants.includes(code);
  }
  grant(code: string, on: boolean) {
    this.wizard.canAddAcknowledged = false;
    this.wizard.grants = on
      ? [...new Set([...this.wizard.grants, code])]
      : this.wizard.grants.filter((x: string) => x !== code);
    const mapping = legacyMapping[code];
    if (mapping && this.wizard.values['Feature permissions']) {
      const feature = mapping[0];
      const levels = this.wizard.grants
        .map((grant: string) => legacyMapping[grant])
        .filter((entry: any) => entry?.[0] === feature)
        .map((entry: any) => entry[1]);
      this.wizard.values['Feature permissions'][feature] = levels.includes('M')
        ? 'M'
        : levels.includes('V')
          ? 'V'
          : 'N';
    }
  }
  permissionRows() {
    const g =
      this.wizard?.grants ||
      this.selected?.grants ||
      this.reviewValues['Granted permissions'] ||
      [];
    return this.m.permissions
      .filter((p: any) => g.includes(p.code))
      .map((p: any) => [p.module, p.label, 'Granted']);
  }

  async file(f: any, event: any) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      this.error = 'Choose a file smaller than 2 MB for the local demo.';
      return;
    }
    if (f.kind === 'image' && !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      this.error = 'Choose a PNG, JPEG or WebP image smaller than 2 MB.';
      return;
    }
    this.setField(f, file.name);
    if (f.kind === 'image') {
      this.wizard.values[f.label + ' preview'] = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.readAsDataURL(file);
      });
    }
  }
  updateRule(i: number, key: string, val: any) {
    const r = this.wizard.values['Field rules'][i];
    r[key] = val;
    if (!r.Visible) r.Required = false;
  }
  addRule() {
    const fields = [
      'First name',
      'Last name',
      'Email',
      'Mobile',
      'Employer',
      'Designation',
      'Country',
      'State',
      'City',
      'Dietary preference',
      'Accessibility needs',
      'Interests',
    ];
    const f = fields.find(
      (x) => !this.wizard.values['Field rules'].some((r: any) => r.Field === x),
    );
    if (f)
      this.wizard.values['Field rules'].push({
        Field: f,
        Visible: true,
        Required: false,
        Order: this.wizard.values['Field rules'].length + 1,
      });
  }
  addSocial(f: any) {
    this.wizard.values[f.label].push({ Platform: '', URL: '' });
  }
  get eventEditor() {
    return this.effectiveAccess.permissions['event-details'] === 'M';
  }
  get eventNames() {
    return this.scopedEvents.map((r: any) => r.values[0]);
  }
  get client() {
    return (
      this.rows.Events.find((e: any) => e.values[0] === this.event)?.details?.Client ||
      'Northstar Technologies'
    );
  }
  get onlyCallingRole() {
    return this.sessionRoles.length > 0 && this.sessionRoles.every((role) => role === 'Telecaller');
  }
  get eventData() {
    const events = new Set(this.scopedEvents.map((row: any) => row.values[0]));
    return this.contactProjection(
      this.regs.filter(
        (r) =>
          events.has(r.event) &&
          r.event === this.event &&
          (!this.onlyCallingRole ||
            r.telecaller === this.auth.session?.name ||
            (this.auth.session?.email === 'telecaller@demo.local' &&
              r.telecaller === 'Neha Singh')),
      ),
      this.calling ? 'Response' : 'Registrations',
    );
  }
  get counters() {
    const a = this.eventData;
    const registered = a.filter((r) => r.registered),
      attended = a.filter((r) => r.attendance === 'Checked in'),
      called = a.filter((r) => r.attempts > 0);
    return {
      assigned: a.length,
      called: called.length,
      attempts: a.reduce((n, r) => n + r.attempts, 0),
      pending: a.length - called.length,
      registered: registered.length,
      approved: registered.filter((r) => r.approval === 'Approved').length,
      attended: attended.length,
      regAttended: attended.filter((r) => r.registered).length,
      walkins: attended.filter((r) => !r.registered && r.walkin).length,
      notAttended: registered.filter((r) => r.attendance !== 'Checked in').length,
    };
  }
  get metrics() {
    const c = this.counters;
    if (this.onlyCallingRole)
      return [
        { label: 'My assigned contacts', value: c.assigned, target: 'calling' },
        { label: 'Unique contacts called', value: c.called, target: 'called' },
        { label: 'Pending contacts', value: c.pending, target: 'pending' },
        { label: 'Call attempts', value: c.attempts, target: 'calling' },
      ];
    if (/DB /.test(this.role))
      return ['DRF', 'Sample', 'Lots', 'Returns']
        .filter((k) => this.accessible(k))
        .map((k) => ({
          label: this.m.entities[k].label,
          value: this.rows[k].length,
          target: 'entity:' + k,
        }));
    if (['Super User', 'Platform Admin'].includes(this.role))
      return ['Clients', 'Events', 'Admin']
        .filter((k) => this.accessible(k))
        .map((k) => ({
          label: this.m.entities[k].label,
          value: this.rows[k].length,
          target: 'entity:' + k,
        }))
        .concat([
          {
            label: 'Registered / attended',
            value: c.registered + ' / ' + c.regAttended,
            target: 'attendance',
          },
        ] as any);
    return [
      { label: 'Registered', value: c.registered, target: 'registered' },
      { label: 'Approved', value: c.approved, target: 'approved' },
      { label: 'Actually attended', value: c.attended, target: 'attended' },
      { label: 'Registered, not attended', value: c.notAttended, target: 'notAttended' },
    ];
  }
  openRoleReports() {
    // Standalone Role Reports is paused. Keep existing callers on Reports.
    this.nav('Reports');
  }
  reportList() {
    this.nav('Reports');
    this.view = 'list';
  }
  openReport(kind: string) {
    if (kind.startsWith('entity:')) return this.nav(kind.slice(7));
    this.view = 'report';
    this.wizard = null;
    this.reportType = kind;
    this.search = '';
    this.search2 = '';
    this.reportPage = 1;
  }
  get reportData() {
    let a = this.eventData;
    if (this.agent !== 'All') a = a.filter((r) => r.telecaller === this.agent);
    if (['calling', 'called', 'pending'].includes(this.reportType) && this.date)
      a = a.filter((r) => !r.lastCall || r.lastCall === this.date);
    if (this.reportType === 'pending') a = a.filter((r) => !r.attempts);
    if (this.reportType === 'called') a = a.filter((r) => r.attempts > 0);
    if (this.reportType === 'registered') a = a.filter((r) => r.registered);
    if (this.reportType === 'approved')
      a = a.filter((r) => r.registered && r.approval === 'Approved');
    if (this.reportType === 'attended') a = a.filter((r) => r.attendance === 'Checked in');
    if (this.reportType === 'notAttended')
      a = a.filter((r) => r.registered && r.attendance !== 'Checked in');
    return a.filter(
      (r) =>
        Object.values(r).join(' ').toLowerCase().includes(this.search.toLowerCase()) &&
        Object.values(r).join(' ').toLowerCase().includes(this.search2.toLowerCase()),
    );
  }
  get calling() {
    return ['calling', 'called', 'pending'].includes(this.reportType);
  }
  get reportHeaders() {
    return this.calling
      ? ['Telecaller', 'Contact', 'Event', 'Attempts', 'Status', 'Last call']
      : [
          'Registration',
          'Attendee',
          'Employer',
          'Registered',
          'Approval',
          'Confirmation',
          'Attendance',
          'Walk-in',
        ];
  }
  get reportRows() {
    const pii = this.canViewPii(this.calling ? 'Response' : 'Registrations');
    return this.reportData.map((r) =>
      this.calling
        ? [
            r.telecaller,
            pii ? r.name : 'Restricted',
            r.event,
            r.attempts,
            r.status,
            r.lastCall || 'Not called',
          ]
        : [
            r.id,
            pii ? r.name : 'Restricted',
            r.company,
            r.registered ? 'Yes' : 'No',
            r.approval,
            r.confirmation,
            r.attendance,
            r.walkin ? 'Yes' : 'No',
          ],
    );
  }
  get reportStats() {
    if (this.calling) {
      const a = this.reportData;
      return [
        ['Assigned contacts in view', a.length],
        ['Unique called', a.filter((r) => r.attempts > 0).length],
        ['Call attempts', a.reduce((n, r) => n + r.attempts, 0)],
        ['Pending', a.filter((r) => !r.attempts).length],
      ];
    }
    const c = this.counters;
    return [
      ['Registered', c.registered],
      ['Registered & attended', c.regAttended],
      ['Registered, not attended', c.notAttended],
      ['Walk-ins attended', c.walkins],
      ['Total attended', c.attended],
    ];
  }
  get assignmentRows() {
    return this.rows.Assignment.map((r: any) => r.values);
  }
  get teamRows() {
    return ['Neha Singh', 'Arjun Das'].map((n) => {
      const a = this.eventData.filter((r) => r.telecaller === n);
      return [
        n,
        a.length,
        a.filter((r) => r.attempts > 0).length,
        a.reduce((n, r) => n + r.attempts, 0),
        a.filter((r) => !r.attempts).length,
      ];
    });
  }
  get sampleRows() {
    return this.m.sampleRows
      .map((r: any) => [
        r.company,
        r.industry,
        r.segment,
        r.city,
        r.designation,
        r.Department,
        r['Profile Level'],
        r['Wishlist match'],
        r.Remarks,
      ])
      .filter(
        (r: any) =>
          r.join(' ').toLowerCase().includes(this.search.toLowerCase()) &&
          r.join(' ').toLowerCase().includes(this.search2.toLowerCase()),
      );
  }
  sample(row: any) {
    this.selected = row;
    this.view = 'sample';
    this.search = '';
    this.search2 = '';
  }
  slug(s: string) {
    return s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  }
  async eventQr(row: any) {
    this.selected = row;
    this.event = row.values[0];
    this.view = 'qr';
    const client = row.details?.Client || 'Northstar Technologies';
    const configured =
      this.configs[client + '|' + row.values[0]]?.path || row.details?.['Public registration path'];
    const path =
      configured?.startsWith('/') && configured.endsWith('/registration')
        ? configured
        : '/' + this.slug(client) + '/' + this.slug(row.values[0]) + '/registration';
    this.publicPath = path;
    this.qrImage = await QRCode.toDataURL(location.origin + path, { width: 220, margin: 2 });
  }
  publicPath = '/northstar-technologies/northstar-roadshow/registration';
  get publicUrl() {
    return location.origin + this.publicPath;
  }
  async previewQr() {
    this.qrImage = await QRCode.toDataURL(this.publicUrl, { width: 220, margin: 2 });
  }
  get publicConfig() {
    return (
      this.configs[this.publicClient + '|' + this.publicEvent] ||
      this.configs[this.publicClient + '|Client default'] || {
        rules: this.m.flows.RegistrationForm.steps[1].fields[0].value,
        status: 'Published',
        message: 'Your registration has been received.',
      }
    );
  }
  get publicLogo() {
    return (
      this.rows.Events.find((row: any) => row.values[0] === this.publicEvent)?.details?.[
        'Event logo preview'
      ] ||
      this.publicConfig.logo ||
      this.rows.Clients.find((r: any) => r.values[0] === this.publicClient)?.details?.[
        'Client logo preview'
      ]
    );
  }
  get publicBanner() {
    return (
      this.rows.Events.find((row: any) => row.values[0] === this.publicEvent)?.details?.[
        'Event banner preview'
      ] || this.publicConfig.banner
    );
  }
  get publicFields() {
    const fields = this.publicConfig.rules
      .filter((rule: any) => rule.Visible)
      .sort((a: any, b: any) => a.Order - b.Order);
    const hierarchy = ['Country', 'State', 'City'];
    const last = Math.max(...fields.map((field: any) => hierarchy.indexOf(field.Field)), -1);
    if (last < 0) return fields;
    const requiredParents = hierarchy
      .slice(0, last)
      .map((Field) => ({ Field, Visible: true, Required: true }));
    const locationFields = [
      ...requiredParents,
      fields.find((field: any) => field.Field === hierarchy[last]),
    ];
    const first = fields.findIndex((field: any) => hierarchy.includes(field.Field));
    return [
      ...fields.slice(0, first),
      ...locationFields,
      ...fields.slice(first).filter((field: any) => !hierarchy.includes(field.Field)),
    ];
  }

  registerPublic(values: any, consent: boolean) {
    this.feedbackAttempt++;
    this.error = '';
    if (!consent) {
      this.error = 'Please accept the event consent terms.';
      return false;
    }
    for (const f of this.publicFields) {
      if (f.Required && !String(values[f.Field] || '').trim()) {
        this.error = f.Field + ' is required.';
        return false;
      }
      if (
        this.isLocation(f.Field) &&
        values[f.Field] &&
        !this.locationOptions(f.Field, values).includes(values[f.Field])
      ) {
        this.error = 'Select a valid ' + f.Field + ' for this location.';
        return false;
      }
    }
    const email = (values['Email'] || '').trim().toLowerCase();
    let r = email
      ? this.regs.find((r) => r.event === this.publicEvent && r.email.toLowerCase() === email)
      : null;
    if (r && r.registered) this.receipt = { id: r.id, duplicate: true };
    else if (r) {
      r.registered = true;
      r.registeredAt = new Date().toISOString();
      r.approval = 'Pending';
      this.receipt = { id: r.id };
    } else {
      r = {
        id: 'REG-' + Date.now(),
        name: [values['First name'], values['Last name']].filter(Boolean).join(' '),
        company: values.Employer || '',
        email,
        mobile: values.Mobile || '',
        event: this.publicEvent,
        client: this.publicClient,
        registered: true,
        registeredAt: new Date().toISOString(),
        approval: 'Pending',
        confirmation: 'Awaiting response',
        attendance: 'Not checked in',
        walkin: false,
        attempts: 0,
        telecaller: 'Unassigned',
        country: values.Country || '',
        state: values.State || '',
        city: values.City || '',
        consent: true,
      };
      this.regs.push(r);
      this.receipt = { id: r.id };
    }
    this.persist();
    return true;
  }
  get menus() {
    return [
      { title: 'Clients', key: 'Clients', keys: [] },
      { title: 'Events', key: 'Events', keys: [] },
      { title: 'Reports', key: 'Reports', keys: [] },
      { title: 'Manage Access', key: '', keys: ['Admin', 'RoleBuilder'] },
      { title: 'Master Data', key: 'MasterData', keys: [] },
    ];
  }
  openMaster() {
    this.nav(this.m.masters.includes(this.key) ? this.key : 'Countries');
    this.openSection = null;
    this.masterFocusRequest.update((value) => value + 1);
  }
  get exportContext(): ExportContext {
    return {
      user: this.auth.session?.email || 'Unrecorded',
      scope: this.key || 'Dashboard',
      filters: {
        search: this.search,
        event: this.event,
        client: this.eventClientFilter,
        stage: this.eventStageFilter,
      },
    };
  }
  maskEmail(value: string): string {
    const [name, domain] = String(value || '').split('@');
    return domain ? (name[0] || '') + '***@' + domain : 'Not recorded';
  }
  userScope(row: any): string {
    if ((row.details?.Roles || []).length === 1 && row.details.Roles[0] === 'Telecaller')
      return 'Own';
    return roleScopeSummary(this.accessForRoles(row.details?.Roles || []).scopes);
  }
  hasAssignedUserScope(roles: string[] = []): boolean {
    return (
      roles.length > 0 &&
      Object.values(this.accessForRoles(roles).scopes).includes('Assigned') &&
      !hasPlatformAdmin(roles) &&
      !roles.every((role) => role === 'Telecaller')
    );
  }
  fieldVisible(field: { label: string; kind?: string }): boolean {
    const key = this.wizard?.key || this.selected?.flow;
    const piiModule = entityPiiModule(key);
    if (piiModule && !this.canViewPii(piiModule) && isPiiField(field.label)) return false;
    if (
      ['Admin', 'UserRoleGrant'].includes(key) &&
      ['Client', 'Event', 'Country', 'State', 'City'].includes(field.label)
    ) {
      const values = this.wizard?.values || this.reviewValues;
      const hasAssignedScope = this.hasAssignedUserScope([values.Roles].flat().filter(Boolean));
      if (['Country', 'State'].includes(field.label)) return false;
      if (field.label === 'Client') return hasAssignedScope;
      if (field.label === 'Event') return hasAssignedScope && !!values.Client;
      return (
        hasAssignedScope && !!values.Client && [values.Event].flat().filter(Boolean).length > 0
      );
    }
    if (field.label === 'Other Target Audience')
      return (this.wizard?.values || this.reviewValues)['Target Audience']?.includes('Others');
    return (
      field.kind !== 'eventcities' ||
      this.wizard?.key === 'Events' ||
      this.wizard?.values['Event Type'] === 'Multi City' ||
      this.recordCities(this.selected || {}).length > 1
    );
  }
  fieldLabel(field: { label: string }): string {
    if (field.label === 'CS Manager details') return 'CS Managers';
    return field.label === 'PIN Code' &&
      (this.wizard?.values || this.reviewValues).Country !== 'India'
      ? 'Postal code'
      : field.label;
  }
  eventCityDetails(row: any) {
    return loadEventCities({ ...row.details, City: row.details?.City || row.values?.[2] });
  }
  eventCityListDetails(row: any): EventCityListRow[] {
    const details = row.details || {};
    const contacts = details['Contact details']?.length
      ? details['Contact details'].map((person: { name: string }) => person.name)
      : details['Key Client Contacts'] || [];
    const clientContact = [...new Set<string>(contacts.filter(Boolean))].join(', ');
    return this.eventCityDetails(row).map((city) => {
      const sheets = (this.rows.DRF || []).filter(
        (sheet: any) =>
          (sheet.details?.Event || sheet.values?.[1]) === row.values[0] &&
          [sheet.details?.City ?? sheet.values?.[2]].flat().includes(city.city) &&
          (!sheet.details?.Client || !details.Client || sheet.details.Client === details.Client),
      );
      return {
        ...city,
        clientContact,
        sheetId: [
          ...new Set<string>(
            sheets.map((sheet: any) => sheet.details?.Sheet || sheet.values?.[0]).filter(Boolean),
          ),
        ].join(', '),
      };
    });
  }
  recordCities(row: any): string[] {
    return [
      ...new Set<string>(
        [row.details?.City || row.details?.Cities || row.values?.[2]].flat().filter(Boolean),
      ),
    ];
  }
  syncEventDrfs(event: any) {
    const rows = this.rows.DRF;
    if (!rows) return;
    for (const city of this.eventCityDetails(event)) {
      if (
        city.dbRequired !== 'Yes' ||
        rows.some(
          (row: any) => row.details?.Event === event.values[0] && row.details?.City === city.city,
        )
      )
        continue;
      rows.unshift({
        id: 'DRF-' + crypto.randomUUID(),
        flow: 'DRF',
        created: new Date().toISOString(),
        history: [],
        values: ['DRF-' + event.id + '-' + city.city, event.values[0], city.city, '1', 'Draft'],
        details: {
          Sheet: 'DRF-' + event.id + '-' + city.city,
          Event: event.values[0],
          Client: event.details.Client,
          Country: city.country,
          State: city.state,
          City: city.city,
          Venue: city.venue,
          'Event Start Date': city.start,
          'Event End Date': city.end,
          Pax: city.pax,
        },
      });
    }
  }
  configureEventCities() {
    const w = this.wizard;
    if (!w) return;
    const cities = (w.values['City details'] ||= []);
    if (w.values['Event Type'] === 'Multi City') {
      while (cities.length < 2) cities.push(nextEventCity(cities.at(-1)));
    } else {
      w.values['City details'] = cities.length ? [cities[0]] : [nextEventCity()];
    }
  }
  migrateReviewData() {
    for (const row of this.rows.Events || []) {
      const cities = this.eventCityDetails(row);
      if (cities.length) {
        row.details['City details'] = cities;
        Object.assign(row.details, eventRollup(cities));
        row.values[3] = row.details.Stage;
        row.values[4] = row.details['Event Status'];
      }
    }
    const seen = new Set<string>();
    this.rows.Admin = (this.rows.Admin || []).filter((row: any) => {
      const email = String(row.values[1] || '')
        .trim()
        .toLowerCase();
      if (!email || seen.has(email)) return false;
      seen.add(email);
      row.values[1] = email;
      row.details = { ...row.details, Name: row.values[0], Email: email };
      row.details.Roles ||= [row.values[2]].filter(Boolean);
      return true;
    });
    const accounts = [...(this.auth.users || [])];
    if (
      this.auth.session?.email &&
      !accounts.some((account) => account.email === this.auth.session?.email)
    )
      accounts.push({
        method: 'Email & Password',
        name: this.auth.session.name,
        email: this.auth.session.email,
        roles: [...(this.auth.session.roles || [this.auth.session.role || 'Super User'])],
      });
    for (const account of accounts)
      if (!seen.has(account.email)) {
        seen.add(account.email);
        this.rows.Admin.push({
          id: 'account:' + account.email,
          values: [
            account.name,
            account.email,
            account.roles.join(', '),
            account.roles.includes('Super User') ? 'All' : 'Assigned',
            account.status || 'Active',
          ],
          details: { Name: account.name, Email: account.email, Roles: [...account.roles] },
          history: [],
          flow: 'Admin',
        });
      }
    const system = this.rows.RoleBuilder.find((r: any) =>
      ['Super User', 'Platform Admin'].includes(r.values[0]),
    );
    if (system) system.locked = true;
    else
      this.rows.RoleBuilder.unshift({
        id: 'system-platform-admin',
        locked: true,
        values: [
          'Platform Admin',
          'Fixed system role',
          'Current approved capabilities',
          'All',
          'Active',
        ],
        details: {
          'Role Name': 'Platform Admin',
          Description: 'Fixed system role with full Platform Admin access.',
          'Role type': 'Internal',
          'Contact details access': normalizePii({}, true),
          'Module scopes': normalizeRoleScopes({}, 'All'),
          'Can add': [...this.m.roles],
        },
        flow: 'RoleBuilder',
        history: [],
      });
    this.rows.RoleBuilder.forEach((r: any) => {
      r.details ||= {};
      r.details['Role type'] ||= 'Internal';
      if (
        this.rows.Admin.some((user: any) =>
          user.details?.Roles?.some(
            (name: string) => canonicalRole(name) === canonicalRole(r.values[0]),
          ),
        )
      )
        r.details['Role type locked'] = true;
      r.details['Contact details access'] = normalizePii(
        r.details['Contact details access'],
        !!r.locked,
      );
      r.details['Can add'] ||= r.locked ? [...this.m.roles] : [];
      if (!r.locked) r.values[3] = roleScopeSummary(r.details?.['Module scopes']);
    });
    for (const draft of Object.values(this.drafts) as any[]) {
      if (draft.key !== 'UserRoleGrant') continue;
      const user = this.userRow(
        String(draft.values?.User || draft.values?.Email || '')
          .trim()
          .toLowerCase(),
      );
      const values = {
        ...copy(draft.values),
        Name: user?.values[0] || '',
        Email: user?.values[1] || '',
        Event: [draft.values?.Event].flat().filter(Boolean),
        City: [draft.values?.City].flat().filter(Boolean),
      };
      this.drafts[this.role + '|Admin|' + (user?.id || 'new')] = {
        ...copy(draft),
        key: 'Admin',
        flow: copy(this.m.flows.Admin),
        row: user ? copy(user) : null,
        values,
        step: 0,
        visited: Math.min(draft.visited || 0, this.m.flows.Admin.steps.length - 1),
      };
    }
  }
  get lastActiveAdmin(): boolean {
    // A paginated directory cannot establish the global admin count; the API enforces it.
    if (this.userApi?.loadPage) return false;
    return (
      this.rows.Admin.filter(
        (r: any) => r.values[4] === 'Active' && hasPlatformAdmin(r.details?.Roles || []),
      ).length <= 1
    );
  }
  saveReviewedUser() {
    if (this.userApi) { void this.saveApiUser(); return; }
    const snapshot = this.reviewSnapshot();
    const w = this.wizard,
      v = copy(w.values),
      email = String(v.Email).trim().toLowerCase();
    const existing = w.row || this.userRow(email);
    const currentRoles = existing?.details?.Roles || [];
    const roles = w.row
      ? [...new Set<string>(v.Roles || [])]
      : [...new Set<string>([...currentRoles, ...(v.Roles || [])])];
    const allowed = this.effectiveAccess.canAdd;
    if (roles.some((role) => !currentRoles.includes(role) && !allowed.includes(role))) {
      this.error = 'You can only assign roles in your Can add list.';
      return;
    }
    if (
      existing?.values[4] === 'Active' &&
      hasPlatformAdmin(currentRoles) &&
      !hasPlatformAdmin(roles) &&
      this.lastActiveAdmin
    ) {
      this.error = 'At least one Platform Admin must remain active.';
      return;
    }
    const row = existing
      ? copy(existing)
      : {
          id: crypto.randomUUID(),
          values: [],
          details: {},
          history: [],
          created: new Date().toISOString(),
          addedBy: this.auth.session?.email,
          flow: 'Admin',
        };
    const requiresAssignments = this.hasAssignedUserScope(roles);
    if (!requiresAssignments) {
      v.Client = '';
      v.Event = [];
      v.City = [];
    }
    const previous = requiresAssignments ? row.details?.['Access assignment'] || {} : {};
    const events = w.row
      ? [v.Event].flat().filter(Boolean)
      : [
          ...new Set([
            ...[previous.Event].flat().filter(Boolean),
            ...[v.Event].flat().filter(Boolean),
          ]),
        ];
    const cities = w.row
      ? [v.City].flat().filter(Boolean)
      : [
          ...new Set([
            ...[previous.City].flat().filter(Boolean),
            ...[v.City].flat().filter(Boolean),
          ]),
        ];
    const name = existing && !w.row ? existing.values[0] : String(v.Name).trim();
    row.details = {
      ...row.details,
      ...copy(v),
      Name: name,
      Email: email,
      Roles: roles,
      'Access assignment': { ...previous, ...copy(v), Roles: roles, Event: events, City: cities },
    };
    for (const name of roles) {
      const heldRole = this.rows.RoleBuilder.find(
        (role: any) => canonicalRole(role.values[0]) === canonicalRole(name),
      );
      if (heldRole) heldRole.details['Role type locked'] = true;
    }
    const status = existing?.values[4] === 'Disabled' ? 'Disabled' : 'Active';
    row.values = [
      name,
      email,
      roles.map((r) => this.labelRole(r)).join(', '),
      roles.includes('Super User') ? 'All' : 'Assigned',
      status,
    ];
    row.history ||= [];
    row.history.push({
      Action: existing ? 'Access updated' : 'User added',
      User: this.auth.session?.email || this.roleName,
      Date: new Date().toISOString(),
    });
    if (!existing) this.rows.Admin.unshift(row);
    else
      this.rows.Admin = this.rows.Admin.map((candidate: any) =>
        candidate.id === row.id ? row : candidate,
      );
    this.invitations.unshift({
      email,
      name,
      roles,
      events,
      cities,
      created: new Date().toISOString(),
      status: 'Prepared locally - not sent',
    });
    delete this.drafts[this.draftKey()];
    if (
      !this.commitReview(snapshot, () =>
        this.auth.upsertDemoUser(
          email,
          name,
          roles,
          v['Authentication method'] || 'Email & Password',
          status,
        ),
      )
    )
      return;
    this.wizard = null;
    this.view = 'list';
    this.notice = 'User access saved. Invitation prepared locally - not sent.';
    if (
      email === this.auth.session?.email &&
      [...roles].sort().join('|') !== [...this.sessionRoles].sort().join('|')
    )
      this.auth.logout();
  }
  get hierarchyUsers() {
    const query = this.userHierarchyQuery.toLowerCase();
    return this.rows.Admin.filter((r: any) =>
      [r.values[0], r.values[1], r.addedBy || ''].join(' ').toLowerCase().includes(query),
    );
  }
  get userHierarchy() {
    return buildUserHierarchy(this.rows.Admin, this.userHierarchyQuery);
  }
  get creatorGroups(): string[] {
    return [
      ...new Set<string>(
        this.hierarchyUsers.map((r: any) => r.addedBy || 'Unknown / legacy creator'),
      ),
    ];
  }
  addedByUsers(creator: string) {
    return this.hierarchyUsers.filter(
      (r: any) => (r.addedBy || 'Unknown / legacy creator') === creator,
    );
  }
  relatedAssignments(row: any): RelatedAssignment[] {
    const email = row.values[1],
      name = row.values[0];
    const result: RelatedAssignment[] = [];
    const uniqueName =
      this.rows.Admin.filter((candidate: any) => candidate.values[0] === name).length === 1;
    const matches = (value: unknown) => value === email || (uniqueName && value === name);
    const add = (entity: string, record: any, field: string, kind: RelatedAssignment['kind']) =>
      result.push({
        id: entity + ':' + record.id + ':' + field,
        entity,
        recordId: record.id,
        field,
        kind,
        title: String(record.values[0]),
      });
    for (const client of this.rows.Clients)
      for (const field of ['Account Manager', 'CS Managers'])
        if ([client.details?.[field]].flat().some(matches)) add('Clients', client, field, 'Client');
    for (const event of this.rows.Events)
      if ([event.details?.['Event Executives']].flat().some(matches))
        add('Events', event, 'Event Executives', 'Event');
    for (const record of this.regs)
      if (matches(record.telecaller))
        result.push({
          id: 'Registration:' + record.id,
          entity: 'registrants',
          recordId: record.id,
          field: 'telecaller',
          kind: 'Calling',
          title: record.id + ' ? ' + record.event,
        });
    for (const assignment of this.rows.Assignment || [])
      if ([assignment.details?.Managers].flat().some(matches))
        add('Assignment', assignment, 'Managers', 'Event');
    // API user mappings are authoritative; only calling work still uses dummy records.
    if (this.userApi) {
      const calling = result.filter(item => item.kind === 'Calling');
      result.splice(0, result.length, ...calling);
    }
    const access = row.details?.['Access assignment'] || row.details || {};
    const client = String(access.Client || row.details?.Client || '');
    const cities = [...new Set<string>([access.City ?? row.details?.City].flat().filter(Boolean))];
    if (client)
      result.push({
        id: 'access:' + row.id + ':Client:' + client,
        entity: 'user-access',
        recordId: row.id,
        field: 'Client',
        kind: 'Client',
        title: client,
        client,
      });
    for (const event of [
      ...new Set<string>([access.Event ?? row.details?.Event].flat().filter(Boolean)),
    ])
      result.push({
        id: 'access:' + row.id + ':' + event,
        entity: 'user-access',
        recordId: row.id,
        field: 'Event',
        kind: 'Event',
        title: event,
        client,
        cities,
      });
    for (const city of cities)
      result.push({
        id: 'access:' + row.id + ':City:' + city,
        entity: 'user-access',
        recordId: row.id,
        field: 'City',
        kind: 'City',
        title: city,
        client,
      });
    for (const record of this.rows.CallingAssign || [])
      for (const field of ['From agent', 'To agent'])
        if (matches(record.details?.[field])) add('CallingAssign', record, field, 'Calling');
    return result;
  }
  beginDisable(candidate: any, hydrated = false) {
    const row = candidate.source || candidate;
    if (this.userApi && !hydrated) {
      if (!this.userRequestPending && !this.userSaving()) void this.loadApiUserDetail(row, true);
      return;
    }
    if (
      row.values[4] === 'Active' &&
      hasPlatformAdmin(row.details?.Roles || []) &&
      this.lastActiveAdmin
    ) {
      this.error = 'The last active Platform Admin cannot be disabled.';
      return;
    }
    this.disableTarget = row;
    this.disableAssignments = this.relatedAssignments(row);
    this.disableSuccessor = '';
    this.disableSuccessors = {};
    this.error = '';
  }
  get successors() {
    return this.rows.Admin.filter(
      (row: any) =>
        row !== this.disableTarget &&
        row.values[4] === 'Active' &&
        this.disableAssignments.every((item) =>
          this.successorsFor(item).some((candidate) => candidate.id === row.id),
        ),
    );
  }
  successorsFor(assignment: RelatedAssignment): any[] {
    const record = this.rows[assignment.entity]?.find((row: any) => row.id === assignment.recordId);
    const source =
      assignment.entity === 'user-access'
        ? this.rows.Admin.find((row: any) => row.id === assignment.recordId)
        : null;
    const required =
      assignment.kind === 'Calling'
        ? ['Telecaller']
        : assignment.field === 'Account Manager'
          ? ['Account Manager']
          : assignment.field === 'CS Managers'
            ? ['Client Servicing Manager']
            : assignment.field === 'Event Executives'
              ? ['Event Executive']
              : assignment.entity === 'Assignment'
                ? [record?.details?.['Manager role']].filter(Boolean)
                : source?.details?.Roles || [];
    return this.rows.Admin.filter(
      (row: any) =>
        row.id !== this.disableTarget?.id &&
        row.values[4] === 'Active' &&
        required.length &&
        (assignment.entity !== 'user-access' ||
          !assignment.client ||
          !row.details?.['Access assignment']?.Client ||
          row.details['Access assignment'].Client === assignment.client) &&
        (row.details?.Roles || []).some((role: string) => required.includes(role)),
    );
  }
  enableUser(candidate: any) {
    const row = candidate.source || candidate;
    if (this.userApi) {
      if (!this.userSaving() && !this.userRequestPending) void this.changeApiUserStatus(row, 'ACTIVE');
      return;
    }
    const snapshot = this.reviewSnapshot();
    row.values[4] = 'Active';
    if (
      !this.commitReview(snapshot, () =>
        this.auth.upsertDemoUser(
          row.values[1],
          row.values[0],
          row.details.Roles || [],
          'Email & Password',
          'Active',
        ),
      )
    )
      return;
    this.notice = 'User enabled.';
  }
  confirmDisable() {
    if (this.userSaving() || this.userRequestPending) return;
    const row = this.disableTarget;
    if (!row) return;
    const snapshot = this.reviewSnapshot();
    if (
      row.values[4] === 'Active' &&
      hasPlatformAdmin(row.details?.Roles || []) &&
      this.lastActiveAdmin
    ) {
      this.error = 'The last active Platform Admin cannot be disabled.';
      return;
    }
    const successor = this.successors.find((r: any) => r.id === this.disableSuccessor);
    if (this.disableSuccessor && !successor) {
      this.error = 'Choose a qualified active successor.';
      return;
    }
    const transfers = this.disableAssignments.map((assignment) => {
      const id = this.disableSuccessors[assignment.id] || this.disableSuccessor;
      return {
        assignment,
        id,
        user: id ? this.successorsFor(assignment).find((user) => user.id === id) : undefined,
      };
    });
    if (transfers.some((item) => item.id && !item.user)) {
      this.error = 'Choose a qualified active successor for each item.';
      return;
    }
    if (this.userApi) {
      void this.changeApiUserStatus(row, 'SUSPENDED', transfers);
      return;
    }
    for (const { assignment, user: successor } of transfers) {
      this.moveAssignment(assignment, row.values[1], successor);
      if (!successor && !this.pendingAssignments.some((item) => item.id === assignment.id))
        this.pendingAssignments.push({ ...assignment, previousUser: row.values[1] });
    }
    row.values[4] = 'Disabled';
    row.history ||= [];
    row.history.push({
      Action: 'Disabled',
      User: this.auth.session?.email,
      Date: new Date().toISOString(),
    });
    const self = row.values[1] === this.auth.session?.email;
    if (
      !this.commitReview(snapshot, () =>
        this.auth.upsertDemoUser(
          row.values[1],
          row.values[0],
          row.details.Roles || [],
          'Email & Password',
          'Disabled',
        ),
      )
    )
      return;
    this.disableTarget = null;
    this.notice = transfers.some((item) => item.user)
      ? 'User disabled. Selected work was reassigned; any remaining work is flagged.'
      : 'User disabled. Unassigned work is flagged.';
    if (self) this.auth.logout();
  }

  private moveAssignment(assignment: RelatedAssignment, previousEmail: string, successor?: any) {
    if (assignment.entity === 'user-access') {
      const source = this.rows.Admin.find((row: any) => row.id === assignment.recordId);
      if (!source) return;
      const access = (source.details['Access assignment'] ||= {
        Client: source.details.Client || '',
        Event: copy(source.details.Event || []),
        City: copy(source.details.City || []),
      });
      const field = assignment.field;
      if (field === 'Client') {
        access.Client = '';
        source.details.Client = '';
      } else if (field === 'City') {
        access.City = [access.City].flat().filter((city: string) => city && city !== assignment.title);
        source.details.City = copy(access.City);
      } else {
        access.Event = [access.Event]
          .flat()
          .filter((event: string) => event && event !== assignment.title);
        source.details.Event = copy(access.Event);
        if (!access.Event.length) {
          access.City = [];
          source.details.City = [];
        }
      }
      if (successor) {
        const target = (successor.details['Access assignment'] ||= {});
        if (field === 'Client') target.Client = assignment.title;
        else if (field === 'City') {
          target.Client ||= assignment.client || '';
          target.City = [...new Set([...[target.City].flat().filter(Boolean), assignment.title])];
        }
        else {
          target.Client ||= assignment.client || '';
          target.Event = [...new Set([...[target.Event].flat().filter(Boolean), assignment.title])];
          target.City = [
            ...new Set([...[target.City].flat().filter(Boolean), ...(assignment.cities || [])]),
          ];
        }
        successor.details.Client = target.Client || '';
        successor.details.Event = copy(target.Event || []);
        successor.details.City = copy(target.City || []);
      }
      return;
    }
    const previous = this.userRow(previousEmail);
    const record =
      assignment.entity === 'registrants'
        ? this.regs.find((row) => row.id === assignment.recordId)
        : this.rows[assignment.entity]?.find((row: any) => row.id === assignment.recordId);
    if (!record) return;
    const holder = assignment.entity === 'registrants' ? record : record.details;
    const value = holder[assignment.field];
    holder[assignment.field] = Array.isArray(value)
      ? [
          ...new Set([
            ...value.filter((item) => item !== previousEmail && item !== previous?.values[0]),
            ...(successor ? [successor.values[0]] : []),
          ]),
        ]
      : successor?.values[0] || '';
    if (
      assignment.entity === 'Clients' &&
      assignment.field === 'CS Managers' &&
      holder['CS Manager details']
    ) {
      holder['CS Manager details'] = holder['CS Manager details'].filter(
        (person: any) => person.Email !== previousEmail && person.Name !== previous?.values[0],
      );
      if (
        successor &&
        !holder['CS Manager details'].some((person: any) => person.Email === successor.values[1])
      )
        holder['CS Manager details'].push({
          Name: successor.values[0],
          Email: successor.values[1],
        });
    }
  }
  assignPending(assignment: RelatedAssignment, userId: string) {
    const user = this.successorsFor(assignment).find((row: any) => row.id === userId);
    if (!user) {
      this.error = 'Choose a qualified active successor.';
      return;
    }
    const snapshot = this.reviewSnapshot();
    const pending = this.pendingAssignments.find((item) => item.id === assignment.id);
    if (!pending) return;
    this.moveAssignment(assignment, pending.previousUser, user);
    this.pendingAssignments = this.pendingAssignments.filter((item) => item.id !== assignment.id);
    if (this.commitReview(snapshot)) this.notice = 'Pending work reassigned.';
  }
  recordLink(candidate: any, column: string, city = '') {
    const row = candidate.source || candidate;
    if (column === 'Events') {
      this.eventClientFilter = row.details?.['Company Name'] || row.values[0];
      this.nav('Events');
      return;
    }
    const entity = column === 'DRF' ? 'DRF' : 'Assets';
    this.relatedPanel = {
      title: column + ' - ' + row.values[0] + (city ? ' - ' + city : ''),
      rows: (this.rows[entity] || [])
        .filter(
          (r: any) =>
            r.details?.Event === row.values[0] &&
            (!city || [r.details?.City].flat().includes(city)),
        )
        .map((r: any) => [r.values[0], r.values[4]]),
    };
  }
  clientContacts(clientName: string): { name: string; email: string }[] {
    const client = this.rows.Clients.find(
      (row: any) => (row.details?.['Company Name'] || row.values[0]) === clientName,
    );
    const people = [
      ...(this.rows.Contacts || [])
        .filter(
          (row: any) =>
            row.values[4] === 'Active' && (row.details?.Client || row.values[3]) === clientName,
        )
        .map((row: any) => ({ name: row.values[0], email: row.details?.Email || row.values[1] })),
      ...(client
        ? [
            { name: client.details?.['Primary Contact'], email: client.details?.Email },
            ...(client.details?.['Secondary contacts'] || []).map((person: any) => ({
              name: person.Name,
              email: person.Email,
            })),
          ]
        : []),
    ];
    return [
      ...new Map<string, { name: string; email: string }>(
        people
          .filter((person) => person.name && person.email)
          .map((person) => [String(person.email).trim().toLowerCase(), person]),
      ).values(),
    ];
  }
  private legacyCsManagers(values: Record<string, any>): { Name: string; Email: string }[] {
    const candidates = this.csManagerOptions;
    const managers = [
      ...(values['CS Managers'] || []).map((name: string) => {
        const matches = candidates.filter((person) => person.Name === name);
        return { Name: name, Email: matches.length === 1 ? matches[0].Email : '' };
      }),
      ...(values['Additional CS Managers'] || []).map((person: any) => ({
        Name: person.Name,
        Email: person.Email,
      })),
    ];
    return managers.filter(
      (person, index) =>
        managers.findIndex((other) =>
          person.Email
            ? other.Email?.toLowerCase() === person.Email.toLowerCase()
            : other.Name === person.Name,
        ) === index,
    );
  }
  get executiveOptions(): { name: string; email: string }[] {
    const role = 'Event Executive';
    const people = [
      ...this.rows.Admin.filter(
        (row: any) => row.values[4] === 'Active' && (row.details?.Roles || []).includes(role),
      ).map((row: any) => ({ name: row.values[0], email: row.details?.Email || row.values[1] })),
      ...this.auth.users
        .filter((user) => user.roles.includes(role) && !this.userRow(user.email))
        .map((user) => ({ name: user.name, email: user.email })),
      ...this.rows.Events.flatMap((row: any) => row.details?.['Executive details'] || []),
    ];
    return [
      ...new Map<string, { name: string; email: string }>(
        people
          .filter((person) => person.name && person.email)
          .map((person) => [
            String(person.email).trim().toLowerCase(),
            { name: person.name, email: person.email },
          ]),
      ).values(),
    ];
  }
  findExecutive(value: string) {
    const query = value.trim().toLowerCase();
    const matches = this.executiveOptions.filter(
      (person) => person.email.toLowerCase() === query || person.name.toLowerCase() === query,
    );
    return matches.length === 1 ? matches[0] : undefined;
  }
  get csManagerAccounts(): { Name: string; Email: string }[] {
    const role = 'Client Servicing Manager';
    return [
      ...this.rows.Admin.filter(
        (row: any) => row.values[4] === 'Active' && (row.details?.Roles || []).includes(role),
      ).map((row: any) => ({ Name: row.values[0], Email: row.details?.Email || row.values[1] })),
      ...this.auth.users
        .filter((user) => user.roles.includes(role) && !this.userRow(user.email))
        .map((user) => ({ Name: user.name, Email: user.email })),
    ];
  }
  get csManagerOptions(): { Name: string; Email: string }[] {
    const people = [
      ...this.csManagerAccounts,
      ...this.rows.Clients.flatMap(
        (row: any) =>
          row.details?.['CS Manager details'] || row.details?.['Additional CS Managers'] || [],
      ),
    ];
    return [
      ...new Map<string, { Name: string; Email: string }>(
        people
          .filter((person) => person.Name && person.Email)
          .map((person) => [
            String(person.Email).trim().toLowerCase(),
            { Name: person.Name, Email: person.Email },
          ]),
      ).values(),
    ];
  }
  selectCsManager(index: number, value: string) {
    const matches = this.csManagerOptions.filter(
      (person) =>
        person.Email.toLowerCase() === value.toLowerCase() ||
        person.Name.toLowerCase() === value.toLowerCase(),
    );
    const person = matches.length === 1 ? matches[0] : undefined;
    if (person) this.wizard.values['CS Manager details'][index] = { ...person };
  }
  addContact(field: any) {
    this.wizard.values[field.label].push(
      field.kind === 'managers'
        ? { Name: '', Email: '' }
        : {
            Name: '',
            Email: '',
            Designation: '',
            'Phone 1': '',
            'Phone 2': '',
            'Give Portal Access': '',
          },
    );
  }
  roleLabels(roles: string[] = []): string {
    return roles.map((role) => this.labelRole(role)).join(', ');
  }
  get userAccessPreview(): string[] {
    const access = this.accessForRoles(this.wizard?.values.Roles || []);
    return PERMISSION_FEATURES.filter((feature) => access.permissions[feature.id] !== 'N').map(
      (feature) =>
        feature.name + ': ' + (access.permissions[feature.id] === 'M' ? 'Manage' : 'View'),
    );
  }
  get userEffectiveAccess() {
    return this.accessForRoles(this.wizard?.values.Roles || this.selected?.details?.Roles || []);
  }

  prepareShare(
    report: string,
    recipient: string,
    scope: string,
    filters: Record<string, unknown>,
    columns: string[],
  ) {
    const snapshot = this.reviewSnapshot();
    columns = this.reportColumns(columns, 'Registrations');
    if (!columns.length) {
      this.error = 'Select at least one report column.';
      return false;
    }
    if (!/^[^ @]+@[^ @]+\.[^ @]+$/.test(recipient)) {
      this.error = 'Choose a client contact with a valid email.';
      return false;
    }
    this.shares.unshift({
      id: crypto.randomUUID(),
      report,
      recipient,
      scope,
      filters: copy(filters),
      columns: [...columns],
      at: new Date().toISOString(),
      status: 'Prepared locally - not sent',
    });
    if (!this.commitReview(snapshot)) return false;
    this.notice = 'Report sharing prepared locally - not sent.';
    return true;
  }

  readonly userRoleLoading = signal(false);
  readonly userRoleError = signal('');
  private userRoleDataLoaded = false;
  private userRoleRequest?: Promise<void>;

  ensureUserRoleData(): Promise<void> {
    if (!this.userApi || this.userRoleDataLoaded) return Promise.resolve();
    if (this.userRoleRequest) return this.userRoleRequest;
    this.userRoleLoading.set(true);
    this.userRoleError.set('');
    const done = this.pendingTasks.add();
    this.userRoleRequest = (async () => {
      try {
        if (this.roleApi) {
          const roles = await this.roleApi.load();
          this.rows.RoleBuilder = roles.map(role => this.withLocalPii(role));
          this.rolesLoaded = true;
          this.userApi!.setRoleCatalog?.(roles);
        } else {
          await this.userApi!.loadRoleOptions?.();
        }
        this.userRoleDataLoaded = true;
      } catch (error) {
        this.userRoleError.set(this.userApiError(error));
      } finally {
        this.userRoleLoading.set(false);
        this.userRoleRequest = undefined;
        done();
      }
    })();
    return this.userRoleRequest;
  }

  async loadApiUsers() {
    if (!this.userApi || this.userRequestPending || this.userSaving()) return;
    const requestedQuery = { ...this.userPagination };
    this.userListLoading = true;
    const done = this.pendingTasks.add();
    this.userRequestPending = true;
    this.userReadState.set('loading');
    this.userReadError.set('');
    this.error = '';
    for (const row of this.rows.Admin || []) this.localUserDetails.set(row.id, copy(row.details || {}));
    if (!this.usersLoaded) this.rows.Admin = [];
    try {
      const result = await (this.userApi.loadPage ? this.userApi.loadPage(requestedQuery) : this.userApi.load());
      if (this.pageKey(requestedQuery) !== this.pageKey(this.userPagination)) return;
      const users = Array.isArray(result) ? result : result.items;
      if (!Array.isArray(result)) this.userPagination = { ...this.userPagination, totalElements: result.totalElements, totalPages: result.totalPages };
      if (!Array.isArray(result) && !users.length && this.userPagination.page > 0 && this.userPagination.page >= result.totalPages) {
        this.userPagination.page = Math.max(0, result.totalPages - 1);
        requestedQuery.page = this.userPagination.page;
        this.userRequestPending = false;
        await this.loadApiUsers();
        return;
      }
      this.rows.Admin = users.map(user => this.withLocalUser(user));
      this.usersLoaded = true;
      this.error = '';
      this.userReadState.set('ready');
    } catch (error) {
      this.userReadError.set(this.userApiError(error));
      this.userReadState.set('error');
    } finally {
      this.userRequestPending = false;
      this.userListLoading = false;
      done();
      if (this.pageKey(requestedQuery) !== this.pageKey(this.userPagination)) void this.loadApiUsers();
    }
  }

  private withLocalUser(user: WorkspaceUserRecord, values?: Record<string, any>): WorkspaceUserRecord {
    const previous = this.rows.Admin.find((item: WorkspaceUserRecord) => item.id === user.id);
    const local = { ...this.localUserDetails.get(user.id), ...previous?.details, ...values };
    const details = { ...local, ...user.details };
    const mappedClients = user.details['Mapped client IDs'];
    if (!values && Array.isArray(mappedClients)) {
      const client = this.rows.Clients.find((item: any) => mappedClients.includes(String(item.clientId ?? item.details?.['Client ID'] ?? item.id)));
      details['Client'] = client?.values[0] || String(mappedClients[0] || '');
    }
    if (!values) {
      for (const kind of ['Event', 'City'] as const) {
        const ids = user.details[kind === 'Event' ? 'Mapped event IDs' : 'Mapped city IDs'];
        if (!Array.isArray(ids)) continue;
        details[kind] = ids.map((id: number) => {
          const row = (this.rows[kind === 'Event' ? 'Events' : 'Cities'] || []).find((item: any) => this.assignmentNumber(item, kind) === id);
          return row?.values[0] || String(id);
        });
      }
      details['Access assignment'] = { ...local['Access assignment'], Client: details.Client, Event: details.Event || [], City: details.City || [] };
    }
    if (values) details['Access assignment'] = { ...(local['Access assignment'] || {}), ...values };
    const result = { ...previous, ...user, details };
    this.localUserDetails.set(user.id, copy(details));
    return result;
  }

  private async prepareApiUser(key: string, row: any) {
    this.key = 'Admin';
    if (this.view !== 'list' && !row) this.view = 'list';
    if (!this.usersLoaded) await this.loadApiUsers();
    if (!this.usersLoaded || !this.userApi) return;
    void this.ensureUserRoleData();
    const done = this.pendingTasks.add();
    this.userRequestPending = true;
    this.userReadState.set('loading');
    this.userReadError.set('');
    this.error = '';
    try {
      const fresh = row ? this.withLocalUser(await this.userApi.get(row.id)) : null;
      if (this.key === 'Admin') this.openTask(key, fresh, true);
      this.userReadState.set('ready');
    } catch (error) {
      this.userReadError.set(this.userApiError(error));
      this.userReadState.set('error');
    } finally {
      this.userRequestPending = false;
      done();
    }
  }

  private async loadApiUserDetail(row: WorkspaceUserRecord, disable = false) {
    if (!this.userApi) return;
    const done = this.pendingTasks.add();
    const originalView = this.view;
    this.userRequestPending = true;
    this.userReadState.set('loading');
    this.userReadError.set('');
    this.error = '';
    try {
      const fresh = this.withLocalUser(await this.userApi.get(row.id));
      if (this.key === 'Admin' && this.view === originalView) {
        this.rows.Admin = this.rows.Admin.map((user: WorkspaceUserRecord) => user.id === fresh.id ? fresh : user);
        if (disable) this.beginDisable(fresh, true);
        else this.viewRecord(fresh, true);
      }
      this.userReadState.set('ready');
    } catch (error) {
      this.userReadError.set(this.userApiError(error));
      this.userReadState.set('error');
    } finally {
      this.userRequestPending = false;
      done();
    }
  }

  /** Temporary static catalog IDs until event/city backend catalogs are integrated. */
  private ensureStaticAssignmentIds(): void {
    for (const [key, field, kind] of [['Events', 'eventId', 'Event'], ['Cities', 'cityId', 'City']] as const) {
      const seeds = this.m.entities[key]?.seed || [];
      const rows = this.rows[key] || [];
      let next = Math.max(0, ...seeds.map((row: any) => row[field] || 0), ...rows.map((row: any) => this.assignmentNumber(row, kind) || 0)) + 1;
      for (const row of rows) {
        const existing = this.assignmentNumber(row, kind);
        row[field] = existing ?? seeds.find((seed: any) => seed.id === row.id)?.[field] ?? next++;
      }
    }
  }

  private assignmentNumber(row: any, kind: 'Event' | 'City'): number | undefined {
    const candidates = [row?.[kind === 'Event' ? 'eventId' : 'cityId'], row?.details?.[kind + ' ID'], row?.details?.[kind + ' code'], row?.id];
    for (const value of candidates) {
      if (!/^\d+$/.test(String(value ?? ''))) continue;
      const id = Number(value);
      if (Number.isInteger(id) && id > 0 && id <= 2147483647) return id;
    }
    return undefined;
  }

  private userAssignmentIds(values: Record<string, any>, updating: boolean): UserAssignmentIds {
    const result: UserAssignmentIds = {};
    const original = this.wizard?.row || this.userRow(values['Email'] || values['User']);
    const unchangedClient = updating && values['Client'] === original?.details?.Client;
    if (Object.hasOwn(values, 'Client') && !unchangedClient) {
      if (!values['Client']) result.clientIds = [];
      else {
        const clients = this.rows.Clients.filter((row: any) => [row.id, row.clientId, row.values[0], row.details?.['Company Name']].includes(values['Client']));
        if (clients.length !== 1) throw new Error('The selected client could not be identified uniquely. Refresh the client list.');
        const clientId = clients[0].clientId ?? clients[0].details?.['Client ID'] ?? clients[0].id;
        if (!clientId) throw new Error('The selected client has no API ID. Refresh the client list.');
        result.clientIds = [String(clientId)];
      }
    }
    for (const kind of ['Event', 'City'] as const) {
      if (!Object.hasOwn(values, kind)) continue;
      const selected = [...new Set([values[kind]].flat().filter(Boolean))];
      const previous = [...new Set([original?.details?.[kind]].flat().filter(Boolean))];
      if (updating && JSON.stringify([...selected].sort()) === JSON.stringify([...previous].sort())) continue;
      const ids = selected.map(value => {
        const matches = (this.rows[kind === 'Event' ? 'Events' : 'Cities'] || []).filter((row: any) =>
          row.id === value || row.values[0] === value || String(this.assignmentNumber(row, kind)) === String(value));
        const id = matches.length === 1 ? this.assignmentNumber(matches[0], kind)
          : matches.length === 0 ? this.assignmentNumber({ id: value }, kind) : undefined;
        if (id === undefined) throw new Error(`The selected ${kind.toLowerCase()} "${value}" has no unique numeric API ID. Load the backend ${kind.toLowerCase()} catalog before saving.`);
        return id;
      });
      result[kind === 'Event' ? 'eventIds' : 'cityIds'] = [...new Set(ids)];
    }
    return result;
  }

  private async saveApiUser() {
    if (!this.userApi || this.userSaving()) return;
    const w = this.wizard;
    const values = copy(w.values);
    const existing = w.row || this.userRow(values.Email || values.User);
    if (w.key === 'UserRoleGrant' && !existing) { this.error = 'Select a saved user.'; return; }
    if (w.key === 'UserRoleGrant') values.Name = undefined;
    const done = this.pendingTasks.add();
    this.userSaving.set(true);
    this.userSuccess.set('');
    this.error = '';
    try {
      const saved = this.withLocalUser(await this.userApi.save(existing?.id, values, this.userAssignmentIds(values, !!existing)), values);
      this.rows.Admin = [saved, ...this.rows.Admin.filter((user: WorkspaceUserRecord) => user.id !== saved.id)];
      delete this.drafts[this.draftKey()];
      const persisted = this.persist();
      if (this.wizard === w) { this.wizard = null; this.key = 'Admin'; this.view = 'list'; }
      this.userReadState.set('ready');
      this.userSuccess.set(existing ? 'User successfully updated.' : 'User created. Activation invitation requested.');
      if (this.userApi.loadPage) {
        this.userSaving.set(false);
        this.userRequestPending = false;
        await this.loadApiUsers();
      }
      this.notice = '';
      this.error = persisted ? '' : 'The account was saved, but additional profile details could not be stored in this browser.';
    } catch (error) {
      this.error = this.userApiError(error);
    } finally {
      this.userSaving.set(false);
      done();
    }
  }

  private async changeApiUserStatus(row: WorkspaceUserRecord, status: 'ACTIVE' | 'SUSPENDED', transfers: { assignment: RelatedAssignment; user?: any }[] = []) {
    if (!this.userApi) return;
    const done = this.pendingTasks.add();
    this.userSaving.set(true);
    this.userStatusPendingId.set(row.id);
    this.userSuccess.set('');
    this.error = '';
    try {
      const saved = this.withLocalUser(await this.userApi.changeStatus(row.id, status));
      for (const { assignment, user } of transfers) {
        this.moveAssignment(assignment, row.values[1], user);
        if (!user && !this.pendingAssignments.some(item => item.id === assignment.id)) this.pendingAssignments.push({ ...assignment, previousUser: row.values[1] });
      }
      this.rows.Admin = this.rows.Admin.map((user: WorkspaceUserRecord) => user.id === saved.id ? saved : user);
      this.disableTarget = null;
      this.persist();
      this.userSuccess.set(status === 'SUSPENDED' ? 'User successfully disabled.' : saved.values[4] === 'Pending' ? 'User reactivated. Activation invitation requested.' : 'User successfully enabled.');
      if (this.userApi.loadPage) { this.userSaving.set(false); await this.loadApiUsers(); }
      if (status === 'SUSPENDED' && row.values[1] === this.auth.session?.email) this.auth.logout();
    } catch (error) {
      this.error = this.userApiError(error);
    } finally {
      this.userStatusPendingId.set(null);
      this.userSaving.set(false);
      done();
    }
  }

  private userApiError(error: unknown): string {
    const status = (error as { status?: number })?.status;
    if (status === 0) return 'The server could not be reached. Please try again.';
    if (status === 401) return 'Your session has ended. Please sign in again.';
    if (status === 403) return 'You do not have permission to perform this user action.';
    if (status === 404) return 'This user no longer exists. Refresh the user list.';
    if (status === 409) return 'The account already exists or this status change is not allowed. Refresh and review the user.';
    if (status === 400 || status === 422) return 'The server rejected the user details or selected roles. Review the form and try again.';
    if (!status && error instanceof Error) return error.message;
    return 'Unable to complete the user request. Please try again.';
  }

  async loadApiRoles() {
    if (!this.roleApi || this.roleRequestPending) return;
    const requestedQuery = { ...this.rolePagination };
    this.roleListLoading = true;
    const done = this.pendingTasks.add();
    this.roleRequestPending = true;
    this.roleReadState.set('loading');
    this.roleReadError.set('');
    const previous = this.rows.RoleBuilder;
    for (const row of previous) {
      if (row.details?.['Contact details access'])
        this.localRolePii.set(row.id, row.details['Contact details access']);
    }
    if (!this.rolesLoaded) this.rows.RoleBuilder = [];
    try {
      const result = this.roleApi.loadPage
        ? await this.roleApi.loadPage(requestedQuery) : await this.roleApi.load();
      if (this.pageKey(requestedQuery) !== this.pageKey(this.rolePagination)) return;
      const records = Array.isArray(result) ? result : result.items;
      if (!Array.isArray(result)) this.rolePagination = { ...this.rolePagination, totalElements: result.totalElements, totalPages: result.totalPages };
      if (!Array.isArray(result) && !records.length && this.rolePagination.page > 0 && this.rolePagination.page >= result.totalPages) {
        this.rolePagination.page = Math.max(0, result.totalPages - 1);
        requestedQuery.page = this.rolePagination.page;
        this.roleRequestPending = false;
        await this.loadApiRoles();
        return;
      }
      this.roleListRecords = records;
      this.rows.RoleBuilder = records.map((row) => this.withLocalPii(row, previous));
      this.rolesLoaded = true;
      this.error = '';
      this.roleReadState.set('ready');
    } catch (error) {
      this.rolesLoaded = false;
      this.error = this.roleApiError(error);
      this.roleReadError.set(this.error);
      this.roleReadState.set('error');
    } finally {
      this.roleRequestPending = false;
      this.roleListLoading = false;
      done();
      if (this.pageKey(requestedQuery) !== this.pageKey(this.rolePagination)) void this.loadApiRoles();
    }
  }

  private withLocalPii(row: WorkspaceRoleRecord, previous = this.rows.RoleBuilder) {
    const local = previous.find((item: any) => item.id === row.id);
    row.details['Contact details access'] = normalizePii(
      local?.details?.['Contact details access'] || this.localRolePii.get(row.id),
    );
    return row;
  }

  private async loadApiRoleDetail(row: WorkspaceRoleRecord) {
    if (!this.rolesLoaded) await this.loadApiRoles();
    if (!this.rolesLoaded || !this.roleApi) return;
    const done = this.pendingTasks.add();
    const originalView = this.view;
    this.roleRequestPending = true;
    this.roleReadState.set('loading');
    this.roleReadError.set('');
    this.error = '';
    try {
      const fresh = this.withLocalPii(await this.roleApi.get(row.id));
      if (this.key === 'RoleBuilder' && this.view === originalView) {
        this.rows.RoleBuilder = this.rows.RoleBuilder.map((item: WorkspaceRoleRecord) =>
          item.id === fresh.id ? fresh : item,
        );
        this.viewRecord(fresh, true);
      }
      this.roleReadState.set('ready');
    } catch (error) {
      if (this.key === 'RoleBuilder' && this.view === originalView) {
        this.error = this.roleApiError(error);
        this.roleReadError.set(this.error);
        this.roleReadState.set('error');
      } else this.roleReadState.set('ready');
    } finally {
      this.roleRequestPending = false;
      done();
    }
  }

  private async prepareApiRole(row: any) {
    if (!this.rolesLoaded) await this.loadApiRoles();
    if (!this.rolesLoaded || !this.roleApi) return;
    const done = this.pendingTasks.add();
    this.roleRequestPending = true;
    this.roleReadState.set('loading');
    this.roleReadError.set('');
    try {
      if (this.roleApi.loadPage) this.rows.RoleBuilder = (await this.roleApi.load()).map(role => this.withLocalPii(role));
      const fresh = row ? this.withLocalPii(await this.roleApi.get(row.id)) : null;
      this.openTask('RoleBuilder', fresh, true);
      this.roleReadState.set('ready');
    } catch (error) {
      this.error = this.roleApiError(error);
      this.roleReadError.set(this.error);
      this.roleReadState.set('error');
    } finally {
      this.roleRequestPending = false;
      done();
    }
  }

  private async saveApiRole() {
    const w = this.wizard;
    const draftKey = this.draftKey();
    const done = this.pendingTasks.add();
    this.roleRequestPending = true;
    this.roleSaving.set(true);
    this.roleSaveSuccess.set('');
    try {
      const saved = await this.roleApi!.save(w.row?.id, w.values);
      saved.details['Contact details access'] = normalizePii(w.values['Contact details access']);
      this.localRolePii.set(saved.id, saved.details['Contact details access']);
      this.rows.RoleBuilder = [
        ...this.rows.RoleBuilder.filter((row: any) => row.id !== saved.id),
        saved,
      ];
      delete this.drafts[draftKey];
      const persisted = this.persist();
      if (this.wizard === w) {
        this.wizard = null;
        this.key = 'RoleBuilder';
        this.view = 'list';
      }
      this.error = persisted
        ? ''
        : 'Role saved, but local PII selections could not be stored in this browser.';
      this.notice = '';
      this.roleSaveSuccess.set(w.row ? 'Role successfully updated.' : 'Role successfully created.');
      if (this.roleApi!.loadPage) { this.roleRequestPending = false; await this.loadApiRoles(); }
    } catch (error) {
      this.error = this.roleApiError(error);
    } finally {
      this.roleRequestPending = false;
      this.roleSaving.set(false);
      done();
    }
  }

  private async deleteApiRole(row: any) {
    const done = this.pendingTasks.add();
    this.roleRequestPending = true;
    try {
      await this.roleApi!.delete(row.id);
      this.rows.RoleBuilder = this.rows.RoleBuilder.filter((item: any) => item.id !== row.id);
      this.persist();
      this.error = '';
      this.notice = 'Role deleted.';
      if (this.roleApi!.loadPage) { this.roleRequestPending = false; await this.loadApiRoles(); }
    } catch (error) {
      this.error = this.roleApiError(error);
    } finally {
      this.roleRequestPending = false;
      done();
    }
  }

  private roleApiError(error: unknown): string {
    const status = (error as { status?: number })?.status;
    if (status === 401) return 'Your session has ended. Please sign in again.';
    if (status === 403) return 'You do not have permission to perform this role action.';
    if (status === 409)
      return 'This role cannot be changed because it is in use or conflicts with another role.';
    if (status === 400 || status === 422)
      return 'The server rejected the role settings. Review the name, permissions and assignable roles.';
    return error instanceof Error && !status
      ? error.message
      : 'Unable to complete the role request. Please try again.';
  }

  saveFeaturePermissions(changes: PermissionChange[]): { success: boolean; error?: string } {
    if (!canOpenPlatformAdminPage(this.role, 'RolePermissions'))
      return { success: false, error: 'Only Platform Admin can configure permissions.' };
    const roles = permissionRoles(this.rows.RoleBuilder);
    const current = initialPermissionValues(
      roles,
      PERMISSION_FEATURES,
      this.featurePermissionValues,
    );
    const keys = new Set<string>();
    for (const change of changes) {
      const role = roles.find((role) => role.id === change.roleId);
      const feature = PERMISSION_FEATURES.find((feature) => feature.id === change.featureId);
      const key = permissionCellKey(change.roleId, change.featureId);
      if (
        !role ||
        !feature ||
        role.fixed ||
        !validPermissionOptions(role, feature).includes(change.next) ||
        keys.has(key)
      )
        return {
          success: false,
          error: 'The changes contain a protected or invalid permission. Review the selection.',
        };
      if (current[role.id][feature.id] !== change.previous)
        return {
          success: false,
          error:
            'Permissions changed since this view was loaded. Discard changes to reload the latest saved permissions.',
        };
      keys.add(key);
    }
    const before = this.featurePermissionValues;
    const next = copy(before) as PermissionValues;
    for (const change of changes)
      next[change.roleId] = { ...next[change.roleId], [change.featureId]: change.next };
    this.featurePermissionValues = next;
    const priorError = this.error;
    if (!this.persist()) {
      this.featurePermissionValues = before;
      const error = this.error;
      this.error = priorError;
      return { success: false, error };
    }
    return { success: true };
  }
  private reviewSnapshot() {
    return {
      rows: copy(this.rows),
      regs: copy(this.regs),
      drafts: copy(this.drafts),
      invitations: copy(this.invitations),
      pendingAssignments: copy(this.pendingAssignments),
      shares: copy(this.shares),
      grants: copy(this.grants),
      configs: copy(this.configs),
      featurePermissionValues: copy(this.featurePermissionValues),
      preparedNotifications: copy(this.preparedNotifications),
      raw: localStorage.getItem('ngage-demo-data'),
    };
  }
  private commitReview(
    snapshot: ReturnType<WorkspaceService['reviewSnapshot']>,
    registry: () => void = () => {},
  ): boolean {
    const restore = () => {
      this.rows = snapshot.rows;
      this.regs = snapshot.regs;
      this.drafts = snapshot.drafts;
      this.invitations = snapshot.invitations;
      this.pendingAssignments = snapshot.pendingAssignments;
      this.shares = snapshot.shares;
      this.grants = snapshot.grants;
      this.configs = snapshot.configs;
      this.featurePermissionValues = snapshot.featurePermissionValues;
      this.preparedNotifications = snapshot.preparedNotifications;
      if (this.wizard?.row)
        this.wizard.row =
          this.rows[this.wizard.flow.entity]?.find((row: any) => row.id === this.wizard.row.id) ||
          this.wizard.row;
      if (this.disableTarget)
        this.disableTarget =
          this.rows.Admin.find((row: any) => row.id === this.disableTarget.id) ||
          this.disableTarget;
    };
    if (!this.persist()) {
      restore();
      return false;
    }
    try {
      registry();
      return true;
    } catch {
      restore();
      try {
        if (snapshot.raw === null) localStorage.removeItem('ngage-demo-data');
        else localStorage.setItem('ngage-demo-data', snapshot.raw);
      } catch {}
      this.error =
        'Unable to save account access in browser storage. Your changes were not applied.';
      return false;
    }
  }
}
