/* ==========================================================================
   Centralized Custom Component Barrel (@/components/custom)
   ========================================================================== */

/* Core UI Primitives */
export { AppButton, type AppButtonProps } from "./app-button";
export { AppCard, AppCardContent, AppCardDescription, AppCardFooter, AppCardHeader, AppCardTitle } from "./app-card";
export { AppInput, type AppInputProps } from "./app-input";
export { AppColorInput, type AppColorInputProps } from "./app-color-input";
export { AppFontStyleInput, type AppFontStyleInputProps } from "./app-font-style-input";
export { AppMarginInput, type AppMarginInputProps } from "./app-margin-input";
export * from "./app-select-parts";
export { AppSelect, type AppSelectProps } from "./app-select";
export { AppSlider, type AppSliderProps } from "./app-slider";
export { AppSwatchPicker, type AppSwatchPickerProps } from "./app-swatch-picker";
export { AppTabs, AppTabPanels, type AppTabsProps, type AppTabItem } from "./app-tabs";
export { AppSegmentBar, type AppSegmentBarProps } from "./app-segment-bar";
export { AppBadge } from "./app-badge";
export { AppMultiSelect, type AppMultiSelectProps } from "./app-multi-select";
export { AppRemoteMultiSelect, type AppRemoteMultiSelectProps } from "./app-remote-multi-select";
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
  AppGridSkeleton,
  ToolGridSkeleton,
  CategoryGridSkeleton,
  HeroSkeleton,
  ToolWorkspaceSkeleton,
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
export { AppAlert, AppAlertTitle, AppAlertDescription, type AppAlertProps } from "./app-alert";

/* Buttons, Toggles & Compact Inputs */
export { AppIconButton, type AppIconButtonProps } from "./app-icon-button";
export { AppLinkButton, type AppLinkButtonProps } from "./app-link-button";
export { AppToggleButton, type AppToggleButtonProps } from "./app-toggle-button";
export { AppFileInput, type AppFileInputProps } from "./app-file-input";
export { AppNativeSelect, type AppNativeSelectProps } from "./app-native-select";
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
export { AppStatusPage, type AppStatusPageProps, type StatusPageVariant } from "./app-status-page";
export { StatCard, type StatCardProps } from "./app-stat-card";

/* Action Buttons, Form Fields & Modals */
export { ActionButton } from "@/components/button";
export * from "@/components/shared/form-field";
export * from "@/components/shared/modal";

/* Site Blocks & Motion Primitives */
export * from "@/components/site";
