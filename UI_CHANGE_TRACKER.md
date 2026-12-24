# User, role, and permission UI change tracker

Created: 2026-12-24  
Last updated: 2026-12-24 (modal-only transfer and added-user handover)  
Source branch: `main`  
Reviewed source HEAD: `78fa5abaf0f87243841fbda7d259a274fa26064f`  
Review window: 2026-12-13 through 2026-12-23 (commits `9002856` through `78fa5ab`, including merged history).  
Comparison baseline: `9002856^` (the parent before the first included change).  
Target branch: **To be filled in**

This file records recent user management, role, and permission UI changes already present in the source branch and provides a checklist for implementing them in another branch. User disabling, work reassignment, and their supporting shared controls are included. The initial review window above is a fixed historical baseline. UI-016 and UI-017 record later implementation changes and their automated/browser verification. The working tree was clean before this document was added.

All target checkboxes start unchecked because the target branch has not been specified or compared. Check an item only after implementing and verifying it there. Commit references identify evidence; some commits also contain service, permission, fixture, or routing changes, so review their diffs before cherry-picking. UI-014 is historical and should not be implemented; UI-016 replaces it. Only the retained users-list behavior from UI-015 should be ported.

## Latest implemented behavior on this branch

- The dedicated transfer page and Continue transfer notification are removed. Handover happens entirely inside the Disable user modal.
- The modal shows the user's identity/status, one receiving-user selector, event/calling and client work checkboxes, an optional reason, and a single Disable user action.
- A checked added-users row shows the actual number of users created by the user being disabled, for example **3 users they added**.
- Its subtitle follows the selected receiver: **Their Added by changes to Neha Kapoor.** Unchecking it preserves the original Added by value and updates the explanation.
- Confirming transfers selected work and selected added-user attribution, records history/reason, and disables the source user in one persisted operation. Unchecked active work goes to the pending-reassignment queue.
- Asha's demo portfolio includes three directly linked sample users: Maya Desai, Kabir Shah, and Tara Iyer. A separate one-time migration also updates saved demo portfolios without duplicating users or reversing previous handovers.
- Eligibility, last-admin and permission checks remain enforced. Stale work requires review; failed persistence or registry updates roll back the operation.

Latest verification: production build passed and all **297 tests across 41 files passed**. Desktop browser checks confirmed the checked three-user row and receiver-specific subtitle; the modal was also checked at 200% zoom during UI-016. Phone-width and full keyboard focus-trap checks remain pending.

## Target implementation checklist

| Target verified | ID | Area / final behavior | Source commits |
| --- | --- | --- | --- |
| [ ] | UI-001 | Role builder: searchable Can Add selection and updated permission presentation | `9002856`, `5fc82d0`, `78fa5ab` |
| [ ] | UI-002 | User form: remove Access preview; select a single role | `39cb1b8`, `a2ffa40` |
| [ ] | UI-003 | Shared multi-select for Can Add and user access selectors | `5fc82d0` |
| [ ] | UI-004 | Illustrated empty states for user searches | `eb208a5` |
| [ ] | UI-014 | Historical transfer page (superseded by UI-016) | `a2ffa40`, `78fa5ab` |
| [ ] | UI-015 | Users list: hidden view switch; transfer notifications superseded by UI-016 | `a2ffa40`, `78fa5ab` |
| [ ] | UI-016 | Modal-only handover and disable; replaces transfer page and continuation notifications | Current working tree, 2026-12-24 |
| [ ] | UI-017 | Added-user handover row with actual count and selected receiver name | Current working tree, 2026-12-24 |

## Implementation details and acceptance checks

Paths below are relative to the repository root. Where a folder is given, review its template, stylesheet, component, and relevant specs together.

### UI-001 — Role builder and Can Add

- Provide the Can Add picker using the shared multi-select; preserve the wider-access warning and Review roles action.
- Keep per-module scope selection inline with module permissions, with All / Assigned / Own options and required-field feedback.
- Show the feature description for the selected permission: view description, manage description, or no-access text. Remove the separate Access summary section from the form.
- Files: `src/app/shared/workspace/components/record-form/{can-add-select.ts,multi-select.ts,record-form.html,record-form.ts,record-form.css}`, `src/app/shared/workspace/components/role-scopes/role-scopes.html`, and `src/app/shared/workspace/data/pages/manage-access/pages/roles-and-permissions/roles-and-permissions.page.json`.
- Dependencies: role options, module scope validation, and warning handling in `src/app/shared/workspace/data-access/workspace.service.ts`.
- Verify: search/select/remove roles, required scope errors, permission description updates, and warning review/save behavior.

### UI-002 — User form and role management

- Remove the Admin user form's Access preview panel.
- Use a single-role dropdown for Admin and UserRoleGrant rather than multi-role selection. Role management must avoid unintended client/event/city changes.
- Files: `src/app/shared/workspace/components/record-form/record-form.html`, `src/app/shared/workspace/data/pages/manage-access/pages/users/users.page.json`, `src/app/features/manage-access/pages/users/users.ts`.
- Dependencies: `src/app/features/manage-access/{services/users.service.ts,models/access-api.models.ts}` and workspace service role normalization/validation. Existing fixtures may still contain role arrays; inspect compatibility handling rather than changing every stored value blindly.
- Verify: create/edit a user with one role, manage a role, and confirm unrelated assignments remain intact.

### UI-003 — Shared multi-select

- Add `WorkspaceMultiSelect` and reuse it for Can Add and multi-value user access fields where configured. Keep Roles as the single-role dropdown described in UI-002.
- Carry over the supporting popover behavior and styles.
- Files: `src/app/shared/workspace/components/record-form/{multi-select.ts,can-add-select.ts,record-form.html,record-form.ts}` and `src/app/shared/design-system/components/popover.{ts,html,css}`.
- Verify: filtering, selection/removal, empty results, disabled controls, keyboard operation, and validation associations. Verify configured Event/City user access selectors, including labels, selected chips, and select-all behavior.

### UI-004 — Empty user search results

- Replace plain “No matching users” text with a centered illustration and status text in user hierarchy and shared user-facing UI.
- Files: `src/app/features/manage-access/pages/users/users.html`, `src/app/shared/components/platform-admin/ui.components.ts`; related layout changes in `src/app/layouts/login/login-layout.css` and `src/index.html`.
- Asset referenced: `public/images/user-not-found-illustration-01.png` (ensure it exists in the target branch).
- Verify: empty results display the illustration without broken images, preserve the status message, and fit narrow screens.

### UI-014 — Disable user and transfer work (historical; superseded by UI-016)

The December 23 implementation used a dedicated transfer table and a separate disable confirmation. That page, its component/spec/styles, and its navigation/state were removed by UI-016. Keep this ID only as historical context; implement the current modal described in UI-016 and UI-017.

### UI-015 — Users list feedback (transfer notifications superseded by UI-016)

- Temporarily hide the List/Hierarchy view switch. Render the invitation/pending-reassignment card only when it has content.
- Historical behavior removed by UI-016: the dismissible transfer status notification and Continue transfer action. Do not restore these when porting.
- Files: `src/app/features/manage-access/pages/users/users.{html,css,ts}`.
- Verify: hidden List/Hierarchy switch, conditional invitation/pending-reassignment card, and absence of the removed transfer notification.

### UI-016 - Modal-only user handover and disabling

Updated: 2026-12-24. Source: current working tree on `main`; commit pending. This replaces UI-014 and the transfer notification/Continue transfer behavior in UI-015.

- Remove the dedicated transfer page, its feature export, layout integration, page-specific state, and continuation snackbar.
- Use the existing Ngage modal, avatar, status badge, inputs, checkbox and button primitives, following the supplied screenshot and local Angular design library.
- Show the user identity, a single qualified receiving-user dropdown, grouped event/calling and client assignment checkboxes, a users-added checkbox when applicable, an optional reason, and the disable warning.
- Perform selected handovers and disabling in one persisted operation. Unchecked active work is detached and retained in the existing pending-reassignment queue; unchecked added users retain their existing Added by attribution.
- For selected users-added handover, update Added by to the receiver and preserve the previous attribution in history. Exclude receivers whose selection would create a hierarchy cycle.
- Preserve role/client eligibility, active receiver checks, last-active-admin protection, permission checks at confirmation, and rollback on persistence or authentication-registry failure. Keep entered form values after recoverable errors.
- Add optional `scrollBody` support to the shared modal to keep header/actions visible while long content scrolls; retain a whole-dialog scroll fallback for very short viewports.
- Files: `src/app/features/manage-access/components/disable-user/disable-user.{html,css,ts,spec.ts}`, `src/app/shared/workspace/models/disable-user.models.ts`, `src/app/shared/workspace/data-access/workspace.service.{ts,spec.ts}`, `src/app/features/manage-access/pages/users/users.{html,css,ts}`, `src/app/features/manage-access/manage-access.ts`, `src/app/layouts/platform-admin/platform-admin.{html,ts}`, and `src/app/shared/design-system/components/modal.{ts,css}`.
- Deleted: `src/app/features/manage-access/pages/user-work-transfer/user-work-transfer.{html,css,ts,spec.ts}`.
- Verify: one-modal transfer and disable, unchecked-work queuing and later reassignment, added-user attribution/history, wrong-role/self/inactive/stale receivers, no common qualified receiver, failure rollback, no-work disabling, Cancel/Escape, and scrolling/reflow.
- Validation: full suite passed (289 tests across 41 files), followed by 73 passing tests across the modal, workspace service and shared design-system suites after final mixed-work/stale-work checks were added. Final `npm run build` passed with existing record-form CSS budget and qrcode CommonJS warnings. Desktop browser inspected at 100% and 200% zoom; qualified receiver selection and Cancel/Escape checked without disabling demo users. Phone-width and complete keyboard focus-trap checks remain pending.

### UI-017 - Added-user row and receiver-specific attribution

Updated: 2026-12-24. Source: current working tree on `main`; commit pending.

- Show a checked count row for users directly added by the user being disabled, using the shared Ngage checkbox and the existing handover panel.
- Update the subtitle to the selected receiver's name, for example: "Their Added by changes to Neha Kapoor." When unchecked, explain that the original attribution stays.
- Match creator emails consistently after trimming and ignoring case, both for the displayed count and the saved handover. Preserve hierarchy cycle protection and handover history.
- Add three linked sample users to Asha's demo portfolio through a separate one-time migration, including already-saved portfolios. Preserve existing users and completed handovers; do not overwrite known attribution or duplicate users.
- Migration: `addUserHandoverDemoData()` uses the `transferAddedUsersDemoV1` marker independently of the older portfolio migration. `WorkspaceService` invokes both migrations and persists when either changes the demo data.
- Files: `src/app/features/manage-access/components/disable-user/disable-user.{html,ts,spec.ts}`, `src/app/shared/workspace/data-access/workspace.service.ts`, and `src/app/shared/workspace/data-access/transfer-demo-data.{ts,spec.ts}`.
- Browser validation: inspected the three-user row, selected Neha Kapoor, and confirmed the subtitle updates to her name. No user was disabled during this check.
- Automated validation: build passed with the existing warnings; all 297 tests across 41 files passed on the standalone regression run. The initial concurrent build/test run hit a 5-second app-test timeout; it passed when rerun without the concurrent build.

## Applying the changes to another branch

1. Fill in the target branch and compare its current implementation against each item; some changes may already be present.
2. Inspect source evidence with `git show <commit> -- <path>` or inspect the full window with `git diff '9002856^' 78fa5ab -- src/app`.
3. Implement shared controls first, then service/schema/routing dependencies and feature screens. For chronological commit review, use: `9002856`, `39cb1b8`, `5fc82d0`, `eb208a5`, `a2ffa40`, `78fa5ab`.
4. Apply the current working-tree changes for UI-016 and UI-017 together; they are not included in the historical commit range. Remove the old transfer page, its exports/layout integration/state, and its continuation notification. Include the shared modal scrolling support and added-user demo migration. Use the latest behavior above instead of restoring UI-014.
5. Review existing relevant specs, especially `role-access-form.spec.ts`, `multi-select.spec.ts`, `popover.spec.ts`, user transfer/service specs, and workspace role/access specs. Run appropriate tests and `npm run build` in the target branch, then perform the acceptance checks above.
6. Record target commit and verification evidence below, then check the corresponding inventory item. Keep this tracker in version control on each branch where it is needed.

## Target implementation log

Use one row per implemented item; implementation and verification can be recorded separately.

| Date | UI ID | Target branch | Target commit / PR | Status | Verification / remaining work |
| --- | --- | --- | --- | --- | --- |
| — | — | — | — | Not started | Target branch not yet compared |

Suggested statuses: `Not started`, `In progress`, `Implemented`, `Verified`, `Blocked`, `Already present`.

## Future user, role, and permission UI changes

Append a row whenever user management, roles, or permissions change in the UI, including related layout, copy, accessibility, and shared controls. Existing IDs are preserved from the original inventory; gaps are intentional. Assign the next UI ID (starting at UI-018), link affected files, and record dependencies and verification. Add an implementation-detail entry when a row needs more explanation. Keep the original snapshot/commit range above unchanged so its baseline remains reproducible.

| ID | Date | Screen / component | Change and expected behavior | Source branch / commit / PR | Files / dependencies | Target branch / commit | Status | Verification |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| UI-016 | 2026-12-24 | Disable user modal | Replace transfer page with single-modal handover and disable | main / working tree | See UI-016 details | Pending port | Implemented | See validation record |
| UI-017 | 2026-12-24 | Added-user handover | Show count and selected receiver; seed linked demo users once | main / working tree | See UI-017 details | Pending port | Implemented | Browser verified; see validation record |

## Review and verification record

- 2026-12-24: Reviewed Git history, changed-file lists, selected diffs, and current component source through `78fa5ab`; created this tracker on `main`, then narrowed it to user, role, and permission changes.
- Initial inventory creation was documentation-only. UI-016 records the subsequent implementation and its validation separately.
- 2026-12-24, UI-016: production build passed; full regression suite passed (289 tests), then final focused checks passed (73 tests). Inspected modal scrolling, fixed footer, receiver selection, cancellation and 200% reflow in desktop Chrome. Browser zoom restored to 100%.
- 2026-12-24, UI-017: production build passed; all 297 regression tests passed. Browser confirmed the checked three-user row and the live Neha Kapoor attribution text. The earlier concurrent-run timeout did not recur in the standalone run.
- The initial snapshot remains fixed at the commit range above. Later changes are recorded explicitly by UI ID, starting with UI-016.
