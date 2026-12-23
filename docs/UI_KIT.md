# Shared UI kit

Import from `@/components/custom` (inside `components/shared` or `custom` itself import the file directly, e.g. `@/components/custom/app-icon-button`, to avoid a barrel cycle). Reuse first; if a prop is missing, add an optional backwards-compatible prop to the component. See `FRONTEND_STANDARDS.md` section 2.

## Buttons and toggles

| Component | Use for | Example |
| --- | --- | --- |
| `AppButton` | Any button. Variants `default/outline/ghost/soft/destructive/link`, `loading`, `leftIcon`, `rightIcon`. `bare` renders an unstyled `<button>` (tiles, thumbnails, custom controls) styled only by `className`. | `<AppButton variant="outline" loading={busy} onClick={save}>Save</AppButton>` |
| `AppIconButton` | Icon-only button. `label` is required (aria-label + tooltip). Ghost + square by default; add `bare` for a custom look. | `<AppIconButton label={t("common.clear")} onClick={clear}><X /></AppIconButton>` |
| `AppLinkButton` | In-page action that looks like a link (`tone` muted or primary). | `<AppLinkButton onClick={back}>{crumb}</AppLinkButton>` |
| `AppToggleButton` | Chip, tab or radio option. `active` drives `aria-pressed` / `aria-selected` (role tab) / `aria-checked` (role radio). `look="pill"` gives the filled chip look; `activeClassName` / `inactiveClassName` customise. | `<AppToggleButton role="tab" look="pill" active={tab === "a"} onClick={() => setTab("a")}>A</AppToggleButton>` |
| `AppSwitch` | On/off setting (`role="switch"`). | `<AppSwitch aria-label="Dark mode" checked={on} onCheckedChange={setOn} />` |
| `AppTabs` | Every tablist (ARIA tab roles, Left/Right/Home/End keys, roving focus). Controlled `value` / `onValueChange`; `items` take `icon`, `count`, `disabled`, `id`/`controls`, `data-testid`. `look`: `pill`, `underline`, `bar`, `tint`, `segmented`, `sheet`, `plain` (style it yourself with `tabClassName` / `activeClassName` / `inactiveClassName`). Never hand-build `role="tablist"`. | `<AppTabs look="underline" aria-label="Views" items={views} value={view} onValueChange={setView} />` |
| `AppSegmentBar` | Numbered segment selector. | `<AppSegmentBar count={5} active={page} onSelect={setPage} />` (active is 1-based) |
| `AppPresetChips` | Quick number shortcuts under a field. | `<AppPresetChips presets={[{ value: 8 }]} current={n} onPick={setN} />` |
| `ActionButton`, `ConditionalActionButton` | Table row actions (view, edit, delete). | `<ActionButton icon={<Pencil />} tooltip="Edit" onClick={edit} />` |

## Inputs

| Component | Use for | Example |
| --- | --- | --- |
| `AppInput` | Text/number input, optional `leftIcon`, `rightElement`. | `<AppInput value={v} onChange={onChange} leftIcon={<Mail />} />` |
| `AppSearchInput` | Search box with icon and optional clear button (`onClear`). | `<AppSearchInput value={q} onChange={onChange} onClear={() => setQ("")} />` |
| `AppTextarea` | Multi-line text. | `<AppTextarea rows={4} value={v} onChange={onChange} />` |
| `AppSelect` | Themed single select. | `<AppSelect value={v} onValueChange={setV} options={opts} />` |
| `AppNativeSelect` | Compact native select (page size). | `<AppNativeSelect value={n} onChange={onChange} options={[{ value: 10 }]} />` |
| `AppCombobox` | Searchable single select. | `<AppCombobox options={opts} value={v} onValueChange={setV} />` |
| `AppMultiSelect` | Searchable multi select. | `<AppMultiSelect options={opts} value={vs} onChange={setVs} />` |
| `AppCheckboxField` | Labelled checkbox. `inline` gives a compact box with the label beside it. Bare box: `AppCheckbox` (`onCheckedChange`, add `aria-label`). | `<AppCheckboxField inline label="Remember" checked={c} onChange={setC} />` |
| `AppSlider` | Numeric range. `fullWidth` stretches it; `inputClassName` styles the range input (height, accent colour). | `<AppSlider value={v} onValueChange={setV} min={0} max={100} />` |
| `AppDatePicker` | Date field. | `<AppDatePicker value={d} onChange={setD} />` |
| `AppColorInput` | Swatch + hex text. `swatchOnly` shows just the swatch (`data-testid="color-native"`), `swatchClassName` sizes it. | `<AppColorInput swatchOnly value={c} onChange={setC} />` |
| `AppSwatchPicker`, `AppFontStyleInput`, `AppMarginInput`, `AppTimezoneSelect` | Specialised pickers. | `<AppColorInput value={c} onChange={setC} />` |
| `AppFileInput` | Hidden file picker opened via ref; returns `File[]` and resets. | `<AppFileInput ref={ref} accept="image/*" onFiles={add} />` |
| `AppCodeEditor` | Code editing area with toolbar. The workspace `viewers/code-editor.tsx` (tinted overlay over `AppTextarea`) stays separate because it depends on the workspace highlighter. | `<AppCodeEditor value={code} onChange={setCode} language="json" />` |
| `TextField`, `NumberField`, `PasswordField`, `SelectField`, `TextAreaField`, `CheckboxField`, `DateField` (`shared/form-field`) | react-hook-form fields with label and error. | `<TextField control={control} name="email" label="Email" error={errors.email} />` |

## Feedback, layout and content

| Component | Use for | Example |
| --- | --- | --- |
| `AppModal` (+ Header/Body/Footer/Icon) | Dialog shell. | `<AppModal open={o} onClose={close} size="md">...</AppModal>` |
| `ConfirmModal`, `DeleteConfirmationModal`, `DetailModal`, `EntityFormModal` (`shared/modal`) | Ready-made dialogs. | `<ConfirmModal isOpen={o} onClose={close} onConfirm={run} title="Delete?" />` |
| `AppAlert` | Notice. `look` is `box` (default), `soft` (tinted error strip) or `compact` (flat inline error under a field). Always `role="alert"`. | `<AppAlert look="compact" id="e1">{error}</AppAlert>` |
| `AppBadge` | Status label; `soft` gives the tinted count pill. | `<AppBadge soft>3</AppBadge>` |
| `AppCard` (+ Header/Content/Footer) | Surface. | `<AppCard><AppCardContent>...</AppCardContent></AppCard>` |
| `StatCard`, `AppSummaryGrid` | KPI tiles, key/value grids. | `<StatCard icon={Users} label="Users" value="12" />` |
| `AppProgress` | Progress bar; `indeterminate` for unknown duration. | `<AppProgress value={40} aria-label="Upload" />` |
| `AppSkeleton` (+ grid variants) | Loading placeholder. | `<AppSkeleton className="h-4 w-1/2" />` |
| `EmptyState`, `ErrorState`, `AppStatusPage` | Empty, error and full-page states. | `<EmptyState title="Nothing here" />` |
| `PageHeader` | Page title, breadcrumbs, action. | `<PageHeader title="Roles" action={<AppButton>New</AppButton>} />` |
| `AppLink`, `AppIcon` | Navigation and icons. | `<AppLink href="/tools">Tools</AppLink>` |
| `AppImage` | Every image. `local` for blob/data previews of user files (no fade, eager); `objectFit`, `frameClassName`, `priority`. | `<AppImage local src={blobUrl} alt="Preview" className="w-full" />` |
| `AppTable*`, `AppSimpleTable` | Table primitives and a typed-column table (`compact`, `striped`, `stickyHeader`, `ariaLabel`). | `<AppSimpleTable compact columns={[{ key: "n", header: "Name", render: (r) => r.name }]} rows={rows} />` |
| `AppTooltip` | Hover/focus hint around one element. | `<AppTooltip content="Copy"><AppIconButton label="Copy">...</AppIconButton></AppTooltip>` |
| `AppDropdownMenu*` | Action and settings menus (Trigger, Content, Item, Label, Separator, Group). | `<AppDropdownMenu><AppDropdownMenuTrigger asChild>...</AppDropdownMenuTrigger><AppDropdownMenuContent>...</AppDropdownMenuContent></AppDropdownMenu>` |
| `AppPopover*` | Small floating panel (Trigger, Content, Anchor). | `<AppPopover><AppPopoverTrigger asChild>...</AppPopoverTrigger><AppPopoverContent>...</AppPopoverContent></AppPopover>` |
| `AppSelectRoot`, `AppSelectTrigger`, `AppSelectContent`, `AppSelectItem`, `AppSelectValue` | Select parts for composed form fields; use `AppSelect` first. | `<AppSelectRoot>...</AppSelectRoot>` |
| `AppDialog*`, `AppSheet*` | Low-level dialog and side-sheet parts when AppModal does not fit. | `<AppSheet><AppSheetTrigger asChild>...</AppSheetTrigger><AppSheetContent>...</AppSheetContent></AppSheet>` |
| `AppLabel`, `AppCheckbox`, `AppAvatar*`, `AppScrollArea` | Primitive parts. | `<AppLabel htmlFor="n">Name</AppLabel>` |
| `AppDownloadMenu` | Export format dropdown. | `<AppDownloadMenu text={result} filename="result" />` |
| `AppDiffViewer`, `AppRegexHighlight` | Diff and regex match views. | `<AppDiffViewer diff={parseUnifiedDiff(patch)} />` |
| `DataTableWithPagination` (`shared/common/data-table`) | Server-paged tables with sort, page size, row actions. | `<DataTableWithPagination data={rows} columns={cols} getRowKey={(r) => r.id} currentPage={p} totalPages={n} onPageChange={setP} />` |
| `CustomPagination` (`shared/common/custom-pagination`) | Stand-alone pager. | `<CustomPagination currentPage={p} totalPages={n} onPageChange={setP} />` |

Raw `<button>`, `<input>`, `<select>`, `<textarea>`, `<table>` and `<img>` belong only in `components/custom` and `components/ui`. Tab bars are `AppToggleButton role="tab"` inside a `role="tablist"` container.

Documented exceptions to "import `components/ui` only from `components/custom`": `components/button/index.ts` (the `Button` wrapper itself), `components/ui/*` (internal imports) and the hidden file input behind a dropzone.
