# Development

## Running locally

Start PostgreSQL, Redis and image storage (needs `.env`; run `bash scripts/setup.sh` once on a new machine so that the
databases exist):

```bash
bash scripts/services/all.sh start
```

Backend (profile `local` is the default, port 8081). `application-local.yaml` expects local development passwords;
override them with the values from your `.env`:

```bash
cd learning-mode/backend
export SPRING_DATASOURCE_PASSWORD=<DB_PASSWORD> SPRING_DATA_REDIS_PASSWORD=<REDIS_PASSWORD>
mvn spring-boot:run
```

Frontend (the backend's local CORS settings allow port 3000):

```bash
cd learning-mode/frontend
npm ci
npm run dev -- -p 3000
```

On a network that inspects HTTPS, `scripts/export-extra-ca.ps1` saves the root certificate that the build and test
scripts then use.

## Frontend standards

**Layers, one direction only:** `app/<route>/page.tsx` (thin) calls `features/<name>/components`, which use
`hooks`, `store` (Redux Toolkit slices and thunks) and `services`. Only services call the API; components never import
the HTTP client. Thunks use `createApiThunk`; every call site shows errors through `getErrorMessage`.

**Shared components:** reuse first, extend with an optional backwards-compatible prop second, create third (in
`components/custom`, with typed props, accessible labels, a test and an export from its index). Raw `<button>`,
`<input>`, `<select>`, `<textarea>`, `<table>` and `<img>` belong only inside `components/custom` and `components/ui`.

**Translation:** all visible text, including `aria-label` and toasts, comes from `src/i18n/messages/en.json` and
`kh.json` with identical keys and placeholders.

**Style:** 2-space indent, double quotes, trailing commas, Prettier. Short comments, no commented-out code, no `any`.
Split components above about 300 lines. Use design tokens, never hard-coded colours
(see [Design system](DESIGN_MIGRATION.md)).

**Done means:** type check, related tests, lint and translation check pass.

## Adding a tool

1. **Catalog entry:** a new Flyway migration with slug, category, names and descriptions in both languages, options,
   strategy `CLIENT_SIDE`, engine code and page text.
2. **Engine:** add the function under `src/tools/client/<family>/`, register it in the family handlers, add the slug to
   `src/tools/client/slugs.ts`, then run `npm run prebuild` to regenerate the manifests.
3. **Screen (optional):** only for a custom layout, one registration in `src/workspace/screens/<family>.ts`.
4. **Documentation (optional):** a typed `ToolDoc` in `src/tools/docs/`, added to `DOC_SOURCES` in
   `src/tools/docs/registry.ts`; check it with `docCoverage`.
5. **Tests:** `new-tool-contract.test.ts` checks the wiring; add a family test and a golden case for the engine.

```ts
import { registerCatalogScreen, registerToolScreen } from "../registry";

registerCatalogScreen("text-tools", { layout: "editor-output" });
registerToolScreen("json-to-typescript", { basicOptions: ["kind", "indent"], outputLanguage: "typescript" });
```

Engines read the time only through their family's `core/clock.ts`, so examples stay reproducible. Destructive output
(for example force push or delete commands) needs a warning, a preview and an explicit confirmation option. Secrets
are never logged, stored in history or placed in share links.

## Tool workspace

Two resizable panes (tabs on phones), options behind one button, live results for cheap tools and Run for the others.
Only options, panel sizes, recent tools and a small result history are kept on the device; share links never carry
files or secrets.

## Shared UI components

Import from `@/components/custom` unless noted.

| Need | Component |
|---|---|
| Any button. Variants `default/outline/ghost/soft/destructive/link`, `loading`, `leftIcon`, `rightIcon`. `bare` renders an unstyled `<button>` (tiles, thumbnails, custom controls) styled only by `className`. | `AppButton` |
| Icon-only button. `label` is required (aria-label + tooltip). Ghost + square by default; add `bare` for a custom look. | `AppIconButton` |
| In-page action that looks like a link (`tone` muted or primary). | `AppLinkButton` |
| Chip, tab or radio option. `active` drives `aria-pressed` / `aria-selected` (role tab) / `aria-checked` (role radio). `look="pill"` gives the filled chip look; `activeClassName` / `inactiveClassName` customise. | `AppToggleButton` |
| On/off setting (`role="switch"`). | `AppSwitch` |
| Every tablist (ARIA tab roles, Left/Right/Home/End keys, roving focus). Controlled `value` / `onValueChange`; `items` take `icon`, `count`, `disabled`, `id`/`controls`, `data-testid`. `look`: `pill`, `underline`, `bar`, `tint`, `segmented`, `sheet`, `plain` (style it yourself with `tabClassName` / `activeClassName` / `inactiveClassName`). Never hand-build `role="tablist"`. | `AppTabs` |
| Numbered segment selector. | `AppSegmentBar` |
| Quick number shortcuts under a field. | `AppPresetChips` |
| Table row actions (view, edit, delete). | `ActionButton`, `ConditionalActionButton` |
| Text/number input, optional `leftIcon`, `rightElement`. | `AppInput` |
| Search box with icon and optional clear button (`onClear`). | `AppSearchInput` |
| Multi-line text. | `AppTextarea` |
| Themed single select. | `AppSelect` |
| Compact native select (page size). | `AppNativeSelect` |
| Searchable single select. | `AppCombobox` |
| Searchable multi select. | `AppMultiSelect` |
| Labelled checkbox. `inline` gives a compact box with the label beside it. Bare box: `AppCheckbox` (`onCheckedChange`, add `aria-label`). | `AppCheckboxField` |
| Numeric range. `fullWidth` stretches it; `inputClassName` styles the range input (height, accent colour). | `AppSlider` |
| Date field. | `AppDatePicker` |
| Swatch + hex text. `swatchOnly` shows just the swatch (`data-testid="color-native"`), `swatchClassName` sizes it. | `AppColorInput` |
| Specialised pickers. | `AppSwatchPicker`, `AppFontStyleInput`, `AppMarginInput`, `AppTimezoneSelect` |
| Hidden file picker opened via ref; returns `File[]` and resets. | `AppFileInput` |
| Code editing area with toolbar. The workspace `viewers/code-editor.tsx` (tinted overlay over `AppTextarea`) stays separate because it depends on the workspace highlighter. | `AppCodeEditor` |
| react-hook-form fields with label and error. | `TextField`, `NumberField`, `PasswordField`, `SelectField`, `TextAreaField`, `CheckboxField`, `DateField` (`shared/form-field`) |
| Dialog shell. | `AppModal` (+ Header/Body/Footer/Icon) |
| Ready-made dialogs. | `ConfirmModal`, `DeleteConfirmationModal`, `DetailModal`, `EntityFormModal` (`shared/modal`) |
| Notice. `look` is `box` (default), `soft` (tinted error strip) or `compact` (flat inline error under a field). Always `role="alert"`. | `AppAlert` |
| Status label; `soft` gives the tinted count pill. | `AppBadge` |
| Surface. | `AppCard` (+ Header/Content/Footer) |
| KPI tiles, key/value grids. | `StatCard`, `AppSummaryGrid` |
| Progress bar; `indeterminate` for unknown duration. | `AppProgress` |
| Loading placeholder. | `AppSkeleton` (+ grid variants) |
| Empty, error and full-page states. | `EmptyState`, `ErrorState`, `AppStatusPage` |
| Page title, breadcrumbs, action. | `PageHeader` |
| Navigation and icons. | `AppLink`, `AppIcon` |
| Every image. `local` for blob/data previews of user files (no fade, eager); `objectFit`, `frameClassName`, `priority`. | `AppImage` |
| Table primitives and a typed-column table (`compact`, `striped`, `stickyHeader`, `ariaLabel`). | `AppTable*`, `AppSimpleTable` |
| Hover/focus hint around one element. | `AppTooltip` |
| Action and settings menus (Trigger, Content, Item, Label, Separator, Group). | `AppDropdownMenu*` |
| Small floating panel (Trigger, Content, Anchor). | `AppPopover*` |
| Select parts for composed form fields; use `AppSelect` first. | `AppSelectRoot`, `AppSelectTrigger`, `AppSelectContent`, `AppSelectItem`, `AppSelectValue` |
| Low-level dialog and side-sheet parts when AppModal does not fit. | `AppDialog*`, `AppSheet*` |
| Primitive parts. | `AppLabel`, `AppCheckbox`, `AppAvatar*`, `AppScrollArea` |
| Export format dropdown. | `AppDownloadMenu` |
| Diff and regex match views. | `AppDiffViewer`, `AppRegexHighlight` |
| Server-paged tables with sort, page size, row actions. | `DataTableWithPagination` (`shared/common/data-table`) |
| Stand-alone pager. | `CustomPagination` (`shared/common/custom-pagination`) |
