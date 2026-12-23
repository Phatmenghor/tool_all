/* ==========================================================================
   Centralized Custom Component Barrel (@/components/custom)
   ========================================================================== */

/* Core UI Primitives */
export { AppButton, type AppButtonProps } from "./app-button";
export { AppCard, AppCardContent, AppCardDescription, AppCardFooter, AppCardHeader, AppCardTitle } from "./app-card";
export { AppInput, type AppInputProps } from "./app-input";
export { AppColorInput, type AppColorInputProps } from "./app-color-input";
export { AppFontStyleInput, type AppFontStyleInputProps, type FontStyleValue } from "./app-font-style-input";
export { AppMarginInput, type AppMarginInputProps, type MarginValues } from "./app-margin-input";
export * from "./app-select-parts";
export { AppSelect, type AppSelectProps, type AppSelectOption } from "./app-select";
export { AppSlider, type AppSliderProps } from "./app-slider";
export { AppSwatchPicker, type AppSwatchPickerProps } from "./app-swatch-picker";
export { AppTabs, type AppTabsProps, type AppTabItem, type AppTabsLook } from "./app-tabs";
export { AppSegmentBar, type AppSegmentBarProps } from "./app-segment-bar";
export { AppBadge } from "./app-badge";
export { AppPresetChips, type AppPresetChipsProps } from "./app-preset-chips";
export { AppMultiSelect, type AppMultiSelectProps, type AppMultiSelectOption } from "./app-multi-select";
export { AppCheckboxField, type AppCheckboxFieldProps } from "./app-checkbox-field";
export { AppDatePicker, type AppDatePickerProps } from "./app-date-picker";
export { AppDownloadMenu, type AppDownloadMenuProps, type ExportFormat } from "./app-download-menu";
export { AppRegexHighlight, type AppRegexHighlightProps, type RegexMatchSpan } from "./app-regex-highlight";
export { AppCodeEditor, type AppCodeEditorProps, type CodeEditorLanguage } from "./app-code-editor";
export { AppDiffViewer, parseUnifiedDiff, type AppDiffViewerProps, type DiffRow, type ParsedDiff } from "./app-diff-viewer";
export { AppSummaryGrid, type AppSummaryGridProps, type SummaryChip, type SummaryRow } from "./app-summary-grid";
export { AppTextarea, type AppTextareaProps } from "./app-textarea";
export { AppTimezoneSelect, type AppTimezoneSelectProps } from "./app-timezone-select";
export { AppCombobox, type ComboboxOption, type AppComboboxProps } from "./app-combobox";
export {
  AppSkeleton,
  AppCardSkeleton,
  AppGridSkeleton,
  ToolCardSkeleton,
  ToolGridSkeleton,
  CatalogGridSkeleton,
  HeroSkeleton,
  ToolWorkspaceSkeleton,
  ToolResultSkeleton,
  AccountPageSkeleton,
} from "./app-skeleton";
export { AppProgress } from "./app-progress";
export {
  AppModal,
  AppModalBody,
  AppModalFooter,
  AppModalHeader,
  AppModalIcon,
  APP_MODAL_SIZES,
  type AppModalProps,
  type AppModalSize,
  type AppModalTone,
} from "./app-modal";
export { AppAlert, AppAlertTitle, AppAlertDescription, type AppAlertProps, type AppAlertLook } from "./app-alert";

/* Buttons, Toggles & Compact Inputs */
export { AppIconButton, type AppIconButtonProps } from "./app-icon-button";
export { AppLinkButton, type AppLinkButtonProps } from "./app-link-button";
export { AppToggleButton, type AppToggleButtonProps } from "./app-toggle-button";
export { AppFileInput, type AppFileInputProps } from "./app-file-input";
export { AppNativeSelect, type AppNativeSelectProps, type AppNativeSelectOption } from "./app-native-select";
export { AppSearchInput, type AppSearchInputProps } from "./app-search-input";
export { AppSwitch, type AppSwitchProps } from "./app-switch";

export {
  AppTable,
  AppTableHead,
  AppTableBody,
  AppTableRow,
  AppTableHeaderCell,
  AppTableCell,
  AppSimpleTable,
  type AppSimpleTableProps,
  type AppTableColumn,
} from "./app-table";

/* Overlays & Primitive Parts */
export { AppLabel } from "./app-label";
export { AppCheckbox } from "./app-checkbox";
export { AppAvatar, AppAvatarImage, AppAvatarFallback } from "./app-avatar";
export { AppScrollArea, AppScrollBar } from "./app-scroll-area";
export {
  AppDropdownMenu,
  AppDropdownMenuTrigger,
  AppDropdownMenuContent,
  AppDropdownMenuItem,
  AppDropdownMenuLabel,
  AppDropdownMenuSeparator,
  AppDropdownMenuGroup,
} from "./app-dropdown-menu";
export {
  AppDialog,
  AppDialogTrigger,
  AppDialogContent,
  AppDialogHeader,
  AppDialogFooter,
  AppDialogTitle,
  AppDialogDescription,
  AppDialogOverlay,
  AppDialogPortal,
} from "./app-dialog";
export { AppPopover, AppPopoverTrigger, AppPopoverContent, AppPopoverAnchor } from "./app-popover";
export { AppSheet, AppSheetTrigger, AppSheetContent, AppSheetHeader, AppSheetTitle, AppSheetDescription } from "./app-sheet";
export { AppTooltip, AppTooltipRoot, AppTooltipTrigger, AppTooltipContent, AppTooltipProvider, type AppTooltipProps } from "./app-tooltip";

/* Navigation, Media & Icons */
export { AppLink, type AppLinkProps } from "./app-link";
export { AppImage, type AppImageProps } from "./app-image";
export { AppIcon, type AppIconProps } from "./app-icon";
export { PageHeader, type PageHeaderProps } from "./app-page-header";
export { AppStatusPage, type AppStatusPageProps, type StatusPageArea, type StatusPageVariant } from "./app-status-page";
export { StatCard, type StatCardProps } from "./app-stat-card";

/* Action Buttons, Form Fields & Modals */
export { ActionButton, ConditionalActionButton } from "@/components/button";
export * from "@/components/shared/form-field";
export * from "@/components/shared/modal";

/* Site Blocks & Motion Primitives */
export * from "@/components/site";
