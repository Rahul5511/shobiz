# Enterprise forms

Prefer Signal Forms for new forms and substantial form rework when the installed Angular version and selected controls support the required behavior. Use typed Reactive Forms when an integration or necessary capability is not supported, and explain the concrete reason. Keep existing working Reactive Forms and template-driven forms for small changes; this preference does not authorize an application-wide migration.

## Signal Forms integration

- Check the installed `@angular/forms` declarations and matching official documentation before choosing APIs. Signal Forms are stable in Angular v22+, but individual APIs and third-party adapters may have a different status. Do not upgrade dependencies merely to change the form approach.
- Own the typed writable signal model and form tree in the feature or form component. Use `form()` and the supported schema/validation APIs from `@angular/forms/signals`; update signal models through signal APIs rather than silently mutating nested objects.
- Bind supported native controls with `[formField]` and import `FormField` in the standalone component. Keep `ngageInput` and `ngageChoice` on the actual native controls so the current theme, labels, focus, and disabled styling remain intact.
- Use one value owner per control. Do not combine `[formField]` with `ngModel`, `formControl`, or `formControlName` on the same element. Verify custom controls and any installed PrimeNG widgets against the supported Signal Forms control contract; do not assume a ControlValueAccessor alone guarantees compatibility.
- Define conditional validation, hidden/disabled/readonly behavior, and server error mapping using the APIs supported by the installed version. Build DTOs deliberately, accounting for hidden/disabled values and the backend contract; do not assume Reactive Forms `.value` or `getRawValue()` semantics apply to a signal model.
- Use the supported submission flow and derive validity, pending, touched, dirty, and submitting state from the form APIs. Preserve the duplicate-submit gate, permission checks, recoverable errors, saved baseline, and unsaved-navigation behavior described below.
- For a scoped migration, preserve existing field defaults, validation timing, create/edit hydration, payloads, accessibility, and error recovery. Verify user input, programmatic updates/reset, conditional fields, disabled controls, submission, and any asynchronous races. A plain `signal()` used elsewhere in a component does not make its form a Signal Form.

Official references: [Signal Forms overview](https://angular.dev/guide/forms/signals/overview), [comparison](https://angular.dev/guide/forms/signals/comparison), and [migration](https://angular.dev/guide/forms/signals/migration).

## Field behavior

- Keep business-specific defaults, conditional fields, and validation in the owning feature. Share only genuinely generic validators/error presentation.
- Derive create/edit mode from a clear contract. Load initial data once per intended record transition without overwriting the user's dirty edits on background refresh.
- Define null versus empty-string/empty-array semantics. Serialize only allowed fields; in Reactive Forms, disabled controls can disappear from `.value`, while `getRawValue()` includes them. For Signal Forms, explicitly select and serialize the intended model fields.
- On conditional changes, add/remove the relevant validators and recompute validity. Decide whether hidden values should be cleared, retained locally, or omitted from the payload.
- Use debounced/cancelable asynchronous validators with meaningful pending states. Handle cascading dropdown invalidation and races; clear a child selection when the parent makes it invalid.
- Associate labels/help/error text with controls. Show errors consistently after touch/submission, use appropriate autocomplete, and move focus to the relevant error summary/field when needed.

## Submission and navigation

Prevent duplicate submissions and reject invalid/pending forms. Map server field errors to controls without overwriting unrelated client errors. Show a safe form-level message for network or unrecognized errors. Preserve user-entered values after failure.

Define dirty state relative to the saved baseline. Mark pristine only after confirmed save, and protect unsaved edits with an appropriate `CanDeactivateFn`; account for pending saves and applicable browser unload limitations. A disabled button alone does not implement permission enforcement.

Dynamic forms do not automatically justify a schema engine. Start with typed conditional configuration; use a discriminated field schema only when there is a real requirement for runtime-defined fields. Keep renderer kinds and validation rules allowlisted rather than executing server-provided code.

The [dynamic-form example](../examples/dynamic-form/usage.md) uses fixed typed controls with a conditional approval note, field errors, and parent-owned submission state.
