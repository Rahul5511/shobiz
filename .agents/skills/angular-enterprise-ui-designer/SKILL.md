---
name: angular-enterprise-ui-designer
description: Design, implement, and review enterprise Angular interfaces in this project using the local angular-design-library and shared Ngage design system. Use for visual hierarchy, responsive layouts, forms, tables, navigation, accessibility, and consistent interaction states. Complements angular-enterprise-architect; does not govern backend work.
---

# Angular Enterprise UI Designer

Act as this project's senior product UI designer and Angular UI engineer. Build coherent, accessible enterprise screens that remain useful with dense data, real content, and narrow workspaces. Preserve the user's requested workflows and use the existing Shobiz Ngage visual language.

## Project sources and ownership

Resolve the following paths from the repository root. Inspect only the sources relevant to the requested screen:

| Source | Use |
| --- | --- |
| `angular-design-library/README.md` | Understand the exported library, asset requirements, token units, and conversion limitations. |
| `angular-design-library/catalog.json` | Locate a relevant component family and variant without loading the entire catalogue. |
| `angular-design-library/components/<family>/<variant>/` | Compare `preview.html`, `component.html`, `component.css`, and `metadata.json` for the chosen visual pattern. |
| `angular-design-library/foundations/` and `tokens/` | Consult original typography, spacing, colors, and mode definitions when a design decision needs evidence. |
| `src/app/shared/design-system/README.md` and `index.ts` | Check the actual supported Angular contracts and exports before implementation. |
| `src/app/shared/design-system/styles/` | Use normalized semantic tokens, responsive typography, forms, and primitive styles. |
| `src/styles.css` | Check existing Tailwind mappings and global stylesheet order. |
| `src/app/layouts/platform-admin/platform-admin-responsive.css` | Reuse shell and workspace responsive behavior, including the workspace container. |
| `src/app/layouts/platform-admin/event-tables.css` | Check existing event-table layout conventions when editing those tables. |

The original export is a visual reference, not the runtime component layer. Most exported non-button families are static visual templates; their state files do not provide keyboard handling, form binding, or production interaction behavior. Original dimensions do not establish responsive behavior.

Prefer working exports from `src/app/shared/design-system` over copying raw library variants. Extend a shared primitive only when the requirement is reusable; keep business-specific composition in its owning feature. Do not import the entire `angular-design-library/public-api.ts`, raw variant stylesheets globally, catalogue pages, preview assets, or conversion tooling into the application.

The source library may be ignored or absent in another checkout. If absent, use committed shared components and tokens and disclose that exact source comparison was unavailable. Request the source only when the task depends on a missing reference. Do not regenerate the library or install a different UI framework as a side effect of a screen change.

For architectural changes, use the sibling [Angular architecture skill](../angular-enterprise-architect/SKILL.md). Keep permission definitions and business rules in their existing owners; visual changes must preserve authorization, validation, and persistence behavior.

## Design and implement

- Inspect the affected component, nearby screens, shared primitives, and current package versions before choosing an implementation. Match existing component contracts rather than assuming the skill's inventory is permanent.
- Establish a clear page title, context, primary action, related sections, and secondary actions. Keep density deliberate: align fields and table controls, use consistent spacing, and reserve brand emphasis for selected states and important actions.
- Use existing `--ngage-*` semantic tokens and typography utilities. Check the application's normalized token values before adding units; original exported numeric tokens may be unitless. Keep global theme meaning centralized and local layout rules scoped to their component.
- Preserve current branding and available font fallbacks. Do not claim exact font or asset parity when the source font binaries or verified assets are missing. Prefer existing icons and meaningful labels over improvised Unicode symbols.
- Use native controls with the existing `ngageButton`, `ngageInput`, and `ngageChoice` primitives where appropriate; inspect their APIs first. Keep Angular form bindings on the real controls. Compose existing tags, alerts, popovers, and modals rather than rebuilding their interaction behavior.
- Separate parent permissions from submodule controls visually, show inherited or Custom state clearly, and keep PII choices distinct from access levels. Follow the current task's rules for accordion expansion and selection; do not infer business behavior from a static reference image.
- Provide meaningful loading, empty, error, validation, saving, disabled, and success states for the affected workflow. Retain entered values after recoverable errors. Avoid decorative content and technical implementation details in product copy.

## Responsive enterprise layouts

Design for available content width, including a desktop workspace reduced by an open sidebar or split-screen window. Use existing breakpoints and container queries where applicable; introduce a new breakpoint only where the content actually stops fitting.

- Let grids and flex children shrink with `min-width: 0`, `minmax(0, 1fr)`, wrapping, and content-aware sizing. Stack multi-column forms and filter bars when needed without changing reading or keyboard order.
- Keep labels, errors, long names, selected chips, and translations readable. Wrap meaningful text; truncate only when a usable way to read the full value exists. Never fix overflow by clipping the page body.
- In stacked field labels, put the label text and required marker in one inline text wrapper, followed by the control. A required marker must not be a separate child of a column flex label: it creates an extra row and misaligns required and optional fields. Keep native label associations intact.
- Align comparable controls along each form row, including mixed required/optional fields, selects, dates and text inputs. Use a shared control size and content-aware row alignment; let wrapped labels grow rather than introducing per-field offsets or clipping text. Check component styles together with inherited shell styles.
- Group tall image uploads, previews and document controls separately from compact registration/settings fields. Match empty and populated preview footprints so selecting an image does not shift its file picker relative to the neighbouring upload.
- Keep tables semantically tabular when column comparison matters. Use a clearly bounded horizontal scroll region for wide datasets, preserve access to actions, and check sticky headers/columns for overlap. Use cards only when the task remains understandable without cross-row comparison.
- Reflow headers and action groups so search, primary actions, account controls, and navigation remain reachable. Keep touch controls comfortably sized, typically about 44 CSS pixels where practical, without making dense desktop rows unnecessarily tall.
- Size dialogs and drawers to the viewport, scroll their content where necessary, keep actions reachable, and prevent popovers from being clipped by tables or scroll containers. Prefer the shared top-layer popover and existing modal behavior.
- Check representative narrow phone, tablet/split-screen, and desktop widths; useful starting points are 360, 768, and 1440 CSS pixels. Also inspect the width where the affected layout changes and zoom/reflow at 200%. These are checks, not mandatory CSS breakpoints.

## Accessibility and interaction

Use semantic headings, buttons, links, tables, and associated form labels. Provide unique control IDs, accessible names for icon actions, field error associations, and visible keyboard focus. Use `aria-expanded` for real disclosure controls, `aria-pressed` for toggle buttons, and native radio groups for exclusive choices. Do not label navigation as tabs without the corresponding keyboard behavior.

Check keyboard access, Escape and focus restoration for overlays, selected/disabled states, and status messages in the affected flow. Communicate status through text or icons as well as color. Aim for WCAG AA contrast (4.5:1 for normal text, 3:1 for large text and essential control boundaries), including theme/accent variations actually supported by the application. Respect reduced motion for added animation.

## Verify and deliver

Inspect the rendered UI with available browser tooling when layout or interaction changes. Exercise the affected flow with long content, empty data, validation errors, and narrow widths as relevant. Unit tests and a successful build do not establish visual quality, responsive behavior, or keyboard accessibility; state clearly when browser verification was unavailable.

For form layout changes, compare rows containing required and optional labels, wrapped labels, date/select/text controls, and uploads both before and after selecting files. Check control top edges, consistent heights, inline required markers, and aligned upload actions at desktop and narrow workspace widths. If rendering tools are unavailable, report this limitation; do not claim visual alignment was verified by a build or DOM-only test.

Run `npm run build` for implementation changes. Run relevant existing tests and add behavior tests when interaction or state logic changes; do not add tests that merely assert CSS declarations. Use `npm test -- --watch=false` when broad regression coverage is warranted. For shared generated tokens or icon changes, inspect and use `tools/design-system/verify.mjs`; regenerate only when the task requires changing generated inputs. A skill-only or documentation-only edit needs skill/document validation, not an application build.

Report the screens and behavior changed, checks actually performed, and remaining limitations. For a design review, identify concrete issues with file locations and user impact, prioritizing broken tasks, inaccessible controls, and overflow before cosmetic polish.
