# Shared component reference (generated; do not edit)

Regenerate: `node scripts/ai-component-reference.mjs`. Component table by need: `docs/DEVELOPMENT.md`.
Workspace parts (panels, viewers, shell) are not listed here: see `src/workspace/`.

## components/custom (50 files)

| File (under src/components) | Exports | Purpose |
|---|---|---|
| `custom/app-alert.tsx` | `AppAlert`, `AppAlertTitle`, `AppAlertDescription` | Application-level Alert wrapping shadcn Alert with consistent radius, plus `look` for soft and compact error messages. |
| `custom/app-avatar.tsx` | `AppAvatar`, `AppAvatarImage`, `AppAvatarFallback` | Avatar (image with initials fallback) parts. |
| `custom/app-badge.tsx` | `AppBadge` | Application-level Badge with Khmer-safe padding; `soft` gives the tinted count-pill look. |
| `custom/app-button.tsx` | `AppButton` | Application-level Button wrapping shadcn Button with loading state, icon slots, and Khmer-safe padding. |
| `custom/app-card.tsx` | `AppCard`, `AppCardContent`, `AppCardDescription`, `AppCardFooter`, `AppCardHeader`, `AppCardTitle` | Surface. (from docs/DEVELOPMENT.md) |
| `custom/app-checkbox-field.tsx` | `AppCheckboxField` | Titled checkbox field matching the top-label + h-10 box geometry of inputs and selects. |
| `custom/app-checkbox.tsx` | `AppCheckbox` | Bare checkbox control; use AppCheckboxField for a labelled one. |
| `custom/app-code-editor.tsx` | `AppCodeEditor` | Reusable IDE-style editable JSON/text code editor with line numbers, validation, format/minify, copy, and download. |
| `custom/app-color-input.tsx` | `AppColorInput` | One colour field for the whole app: a swatch on the left opens the system colour picker, a text box on the right takes a typed colour ("#1d4ed8", "1d4ed8", "#fff", "rgb(29, 78, 216)" or a name like... |
| `custom/app-combobox.tsx` | `AppCombobox` | AppCombobox: fully custom searchable select. |
| `custom/app-date-picker.tsx` | `AppDatePicker` | AppDatePicker: custom date picker (no native <input type="date">). |
| `custom/app-dialog.tsx` | `AppDialog`, `AppDialogTrigger`, `AppDialogContent`, `AppDialogHeader`, `AppDialogFooter`, `AppDialogTitle`, `AppDialogDescription`, `AppDialogOverlay`, `AppDialogPortal` | Low-level dialog parts for custom dialog layouts; prefer AppModal for standard dialogs. |
| `custom/app-diff-viewer.tsx` | `parseUnifiedDiff`, `AppDiffViewer` | Parses unified diff text into structured hunk/add/remove/context rows. |
| `custom/app-download-menu.tsx` | `AppDownloadMenu` | Reusable multi-format download dropdown (.txt, .pdf, .json, .md, .csv, .html, plus original extension when present). |
| `custom/app-dropdown-menu.tsx` | `AppDropdownMenu`, `AppDropdownMenuTrigger`, `AppDropdownMenuContent`, `AppDropdownMenuItem`, `AppDropdownMenuLabel`, `AppDropdownMenuSeparator`, `AppDropdownMenuGroup` | Dropdown menu parts (trigger, content, items) for action and settings menus. |
| `custom/app-file-input.tsx` | `AppFileInput` | Visually hidden file picker, opened from a button or dropzone through its ref. |
| `custom/app-font-style-input.tsx` | `AppFontStyleInput` | One font-style field for the whole app: size (pt) and colour side by side in one compact control. |
| `custom/app-icon-button.tsx` | `AppIconButton` | Icon-only button with a required accessible label (also used as the tooltip). |
| `custom/app-icon.tsx` | `AppIcon` | Standardized icon wrapper enforcing consistent Lucide strokeWidth (1.85) and sizing. |
| `custom/app-image.tsx` | `AppImage` | Every image. `local` for blob/data previews of user files (no fade, eager); `objectFit`, `frameClassName`, `priority`. (from docs/DEVELOPMENT.md) |
| `custom/app-input.tsx` | `AppInput` | Application-level Input wrapping shadcn Input with optional left icon and right action/addon. |
| `custom/app-label.tsx` | `AppLabel` | Form label: the shared themed <label>. |
| `custom/app-link-button.tsx` | `AppLinkButton` | Text-only button that looks like a link (breadcrumb, "show more", inline action). |
| `custom/app-link.tsx` | `AppLink` | Application-level Link wrapping next/link with consistent variants and safe external-link defaults. |
| `custom/app-margin-input.tsx` | `AppMarginInput` | One margin field for the whole app: Top / Right / Bottom / Left laid out around a small page, so it is clear which side each number sets. |
| `custom/app-modal.tsx` | `APP_MODAL_SIZES`, `AppModal`, `AppModalIcon`, `AppModalHeader`, `AppModalBody`, `AppModalFooter` | AppModal: the ONE modal shell of the app (Radix Dialog). |
| `custom/app-multi-select.tsx` | `AppMultiSelect` | Dropdown for picking several things: a field-style trigger that sums up the choice, and a list of ticks with All / None. |
| `custom/app-native-select.tsx` | `AppNativeSelect` | Native browser <select> for compact toolbars (page size, rows) where the themed dropdown is too heavy. |
| `custom/app-popover.tsx` | `MENU_SURFACE`, `AppPopover`, `AppPopoverTrigger`, `AppPopoverContent`, `AppPopoverAnchor` | Popover parts (trigger, content, anchor) for small floating panels. |
| `custom/app-progress.tsx` | `AppProgress` | Application-level Progress bar wrapping shadcn Progress, with an optional indeterminate mode. |
| `custom/app-regex-highlight.tsx` | `AppRegexHighlight` | Reusable inline regex match highlighter using Unicode code-point offsets matching regexTester. |
| `custom/app-scroll-area.tsx` | `AppScrollArea`, `AppScrollBar` | Themed scroll container. |
| `custom/app-search-input.tsx` | `AppSearchInput` | Search box with a leading icon and an optional clear button. |
| `custom/app-segment-bar.tsx` | `AppSegmentBar` | Segmented step bar: one tappable segment per step. |
| `custom/app-select-parts.tsx` | `AppSelectRoot`, `AppSelectContent`, `AppSelectItem`, `AppSelectTrigger`, `AppSelectValue` | Select primitive parts for composed selects (form fields, custom layouts); use AppSelect for the common case. |
| `custom/app-select.tsx` | `AppSelect` | Application-level Select: the themed dropdown (not the browser's native list), without a label wrapper, for toolbars and forms. |
| `custom/app-sheet.tsx` | `AppSheet`, `AppSheetTrigger`, `AppSheetContent`, `AppSheetHeader`, `AppSheetTitle`, `AppSheetDescription` | Side sheet (drawer) parts. |
| `custom/app-skeleton.tsx` | `AppSkeleton`, `AppGridSkeleton`, `ToolGridSkeleton`, `CategoryGridSkeleton`, `HeroSkeleton`, `ToolWorkspaceSkeleton`, `AccountPageSkeleton` | Application-level Skeleton components with animated layouts for public and admin pages. |
| `custom/app-slider.tsx` | `AppSlider` | Application-level range slider with an optional inline label, themed with the primary colour. |
| `custom/app-stat-card.tsx` | `StatCard` | Reusable KPI / statistics card for dashboards and overview pages. |
| `custom/app-status-page.tsx` | `AppStatusPage` | Custom unified status / error / maintenance / not-found page component for public, admin, and account areas. |
| `custom/app-summary-grid.tsx` | `AppSummaryGrid` | Single-card responsive summary layout: 2-per-row stats on md+ with full-width blocks/lists and 1-per-row on mobile. |
| `custom/app-swatch-picker.tsx` | `AppSwatchPicker` | Application-level colour chooser: preset dots plus a rainbow button that opens the full colour picker. |
| `custom/app-switch.tsx` | `AppSwitch` | On/off switch (role="switch") for settings that apply immediately. |
| `custom/app-table.tsx` | `AppTable`, `AppTableHead`, `AppTableBody`, `AppTableRow`, `AppTableHeaderCell`, `AppTableCell`, `AppSimpleTable` | Shared table: styled primitives (AppTable*) plus AppSimpleTable for typed columns and rows. |
| `custom/app-tabs.tsx` | `AppTabs`, `AppTabPanels` | One accessible tablist: ARIA tab roles, roving focus, Left/Right/Home/End keys. |
| `custom/app-textarea.tsx` | `AppTextarea` | Application-level multiline text input wrapping the shared UI Textarea. |
| `custom/app-timezone-select.tsx` | `AppTimezoneSelect` | Reusable searchable worldwide timezone & UTC offset selector built on AppCombobox and exported via @/components/custom. |
| `custom/app-toggle-button.tsx` | `AppToggleButton` | Selectable chip / tab / radio button with the right ARIA state for its role. |
| `custom/app-tooltip.tsx` | `AppTooltip`, `AppTooltipRoot`, `AppTooltipTrigger`, `AppTooltipContent`, `AppTooltipProvider` | Tooltip: wrap any element to show a hint on hover and focus. |

## components/shared (24 files)

| File (under src/components) | Exports | Purpose |
|---|---|---|
| `shared/avator/custom-avator.tsx` | `CustomAvatar` | Avatar that opens a larger preview on hover. |
| `shared/common/auth-bootstrap.tsx` | `AuthBootstrap` | Restores the session from cookies/storage, silently exchanges refresh tokens when needed, and syncs profile/favourites. |
| `shared/common/copy-text.ts` | `copyText` | One shared way to copy: falls back when the Clipboard API is blocked, and says so when nothing could be copied. |
| `shared/common/custom-pagination.tsx` | `CustomPagination` | Stand-alone pager. (from docs/DEVELOPMENT.md) |
| `shared/common/custom-select.tsx` | `CustomSelect` | No descriptive header comment. |
| `shared/common/data-table.tsx` | `DataTableWithPagination` | Dynamic data table with optional toolbar header, sortable columns, scroll controls, and pagination. |
| `shared/common/loading.tsx` | - | Loading state for the shared/common routes. |
| `shared/common/row-detail.tsx` | `RecordDetailModal`, `RowDetail` | RowDetail: the eye action. |
| `shared/common/scroll-to-top-on-route-change.tsx` | `ScrollToTopOnRouteChange` | Every move to another page starts at the top (scroll 0). |
| `shared/common/show-toast.tsx` | `showToast` | No descriptive header comment. |
| `shared/common/staff-guard.tsx` | `StaffGuard` | Client-side gate for the dashboard. |
| `shared/common/top-loader.tsx` | `TopLoader` | Global route-change progress bar powered by nprogress (replaces nextjs-toploader). |
| `shared/editor/rich-text-editor.tsx` | `RichTextEditor` | Rich-text editor (TipTap) for tool guides and FAQs. |
| `shared/editor/rt-extensions.ts` | `RtSpan`, `Callout` | TipTap extensions that emit ONLY the `rt-*` classes the backend sanitizer allows (never inline colours / sizes). |
| `shared/form-field/date-field.tsx` | `DateField` | react-hook-form date field backed by the custom AppDatePicker. |
| `shared/form-field/form-grid.ts` | `FORM_GRID` | Responsive field grid, sized by its container rather than the viewport: two columns once two 16rem cells fit, otherwise one, in DOM (tab) order. |
| `shared/form-field/password-field.tsx` | `PasswordField` | Password input with a show / hide toggle. |
| `shared/form-field/select-field.tsx` | `SelectField` | Select bound to a react-hook-form control. |
| `shared/form-field/text-area-field.tsx` | `TextareaField` | Textarea bound to a react-hook-form control. |
| `shared/form-field/text-field.tsx` | `TextField` | Text input bound to a react-hook-form control. |
| `shared/modal/confirm-modal.tsx` | `ConfirmModal` | ConfirmModal: reusable confirmation dialog on AppModal. |
| `shared/modal/delete-confirmation-modal.tsx` | `DeleteConfirmationModal` | Delete confirmation built on ConfirmModal (destructive button, translated labels). |
| `shared/modal/detail-modal.tsx` | `DetailModal`, `DetailSection`, `DetailItem`, `AuditSection` | DetailModal: the ONE read-only detail dialog, built on AppModal (header / scrollable body / footer). |
| `shared/modal/entity-form-modal.tsx` | `EntityFormModal` | Create / edit dialog shell for admin forms (translated titles, hints and buttons). |
