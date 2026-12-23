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
| `AppSegmentBar` | Numbered segment selector. | `<AppSegmentBar count={5} active={i} onSelect={setI} />` |
| `AppPresetChips` | Quick number shortcuts under a field. | `<AppPresetChips presets={[{ value: 8 }]} current={n} onPick={setN} />` |
| `ActionButton`, `ConditionalActionButton` | Table row actions (view, edit, delete). | `<ActionButton type="edit" onClick={edit} />` |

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
| `AppCheckboxField` | Labelled checkbox. | `<AppCheckboxField label="Remember" checked={c} onChange={setC} />` |
| `AppSlider` | Numeric range. | `<AppSlider value={v} onValueChange={setV} min={0} max={100} />` |
| `AppDatePicker` | Date field. | `<AppDatePicker value={d} onChange={setD} />` |
| `AppColorInput`, `AppSwatchPicker`, `AppFontStyleInput`, `AppMarginInput`, `AppTimezoneSelect` | Specialised pickers. | `<AppColorInput value={c} onChange={setC} />` |
| `AppFileInput` | Hidden file picker opened via ref; returns `File[]` and resets. | `<AppFileInput ref={ref} accept="image/*" onFiles={add} />` |
| `AppCodeEditor` | Code editing area. | `<AppCodeEditor value={code} onChange={setCode} language="json" />` |
| `TextField`, `NumberField`, `PasswordField`, `SelectField`, `TextAreaField`, `CheckboxField`, `DateField` (`shared/form-field`) | react-hook-form fields with label and error. | `<TextField control={control} name="email" label="Email" error={errors.email} />` |

## Feedback, layout and content

| Component | Use for | Example |
| --- | --- | --- |
| `AppModal` (+ Header/Body/Footer/Icon) | Dialog shell. | `<AppModal open={o} onClose={close} size="md">...</AppModal>` |
| `ConfirmModal`, `DeleteConfirmationModal`, `DetailModal`, `EntityFormModal` (`shared/modal`) | Ready-made dialogs. | `<ConfirmModal isOpen={o} onClose={close} onConfirm={run} />` |
| `AppAlert` | Inline notice. | `<AppAlert><AppAlertDescription>Saved</AppAlertDescription></AppAlert>` |
| `AppBadge` | Status label. | `<AppBadge variant="secondary">New</AppBadge>` |
| `AppCard` (+ Header/Content/Footer) | Surface. | `<AppCard><AppCardContent>...</AppCardContent></AppCard>` |
| `StatCard`, `AppSummaryGrid` | KPI tiles, key/value grids. | `<StatCard icon={Users} label="Users" value="12" />` |
| `AppProgress`, `AppSkeleton` (+ grid variants) | Progress and loading placeholders. | `<AppProgress value={40} />` |
| `EmptyState`, `ErrorState`, `AppStatusPage` | Empty, error and full-page states. | `<EmptyState title="Nothing here" />` |
| `PageHeader` | Page title, breadcrumbs, action. | `<PageHeader title="Roles" action={<AppButton>New</AppButton>} />` |
| `AppLink`, `AppImage`, `AppIcon` | Navigation, images, icons. | `<AppLink href="/tools">Tools</AppLink>` |
| `AppDownloadMenu` | Export format dropdown. | `<AppDownloadMenu onDownload={save} />` |
| `AppDiffViewer`, `AppRegexHighlight` | Diff and regex match views. | `<AppDiffViewer diff={text} />` |
| `DataTableWithPagination` (`shared/common/data-table`) | Server-paged tables with sort, page size, row actions. | `<DataTableWithPagination data={rows} columns={cols} getRowKey={(r) => r.id} ... />` |
| `CustomPagination` (`shared/common/custom-pagination`) | Stand-alone pager. | `<CustomPagination currentPage={p} totalPages={n} onPageChange={setP} />` |

Raw `<button>`, `<input>`, `<select>`, `<textarea>` belong only in `components/custom` and `components/ui`.
