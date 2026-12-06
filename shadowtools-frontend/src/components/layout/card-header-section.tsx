/* Admin page header card: title + New button on top, full-width search bar, and left-aligned collapsible filters. */
"use client";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ArrowLeft, ChevronDown, Search, SlidersHorizontal, X } from "lucide-react";
import React, { useId, useState } from "react";
import { AppButton, AppCard, AppCardContent, AppInput, AppLink } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { useRouter } from "@/hooks/use-router";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/redux/store/use-mobile";
import { ActionButton } from "../button/action-button";

interface BreadcrumbItemType {
  label: string;
  href?: string;
}

export interface CardHeaderSectionProps {
  breadcrumbs?: BreadcrumbItemType[];
  title?: string;
  searchPlaceholder?: string;
  searchValue?: string;
  onSearchChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  /** Search button click / Enter: commit the search right now (no debounce). */
  onSearchSubmit?: (value: string) => void;
  buttonText?: string;
  buttonIcon?: React.ReactNode;
  buttonTooltip?: string;
  customAddNewButton?: React.ReactNode;
  buttonHref?: string;
  back?: boolean;
  openModal?: () => void;
  /** The filter dropdowns. Shown inline on lg+, in a collapsible panel below lg. */
  customSelect?: React.ReactNode;
  /** Number of filters that differ from their defaults: drives the badge and the Clear / Reset buttons. */
  activeFilterCount?: number;
  onClearFilters?: () => void;
  /** Controlled open state of the small-screen filter panel (omit for an uncontrolled one). */
  filtersOpen?: boolean;
  onFiltersOpenChange?: (open: boolean) => void;
  tabs?: React.ReactNode;
  children?: React.ReactNode;
  children1?: React.ReactNode;
}

export const CardHeaderSection: React.FC<CardHeaderSectionProps> = ({
  title,
  searchPlaceholder = "Search...",
  searchValue,
  customAddNewButton,
  onSearchChange,
  onSearchSubmit,
  buttonText,
  buttonTooltip,
  children1,
  buttonIcon,
  children,
  back,
  buttonHref,
  openModal,
  customSelect,
  activeFilterCount = 0,
  onClearFilters,
  filtersOpen,
  onFiltersOpenChange,
  tabs,
}) => {
  const router = useRouter();
  const isMobile = useIsMobile();
  const { t } = useOptionalI18n();
  const panelId = useId();
  const [innerOpen, setInnerOpen] = useState(activeFilterCount > 0);
  const open = filtersOpen ?? innerOpen;
  const setOpen = (v: boolean) => (onFiltersOpenChange ? onFiltersOpenChange(v) : setInnerOpen(v));

  const hasNew = !!((buttonText && buttonHref) || customAddNewButton || (buttonText && openModal));
  const showTopRow = !!(back || isMobile || title || hasNew);
  const hasBodyBelowTitle = !!(onSearchChange || customSelect || children || children1);

  const newButton = (
    <>
      {buttonText && buttonHref && (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <AppLink href={buttonHref}>
                <AppButton className="h-10 shrink-0 gap-2 px-5 py-0">
                  {buttonIcon}
                  {buttonText}
                </AppButton>
              </AppLink>
            </TooltipTrigger>
            {buttonTooltip && <TooltipContent><p>{buttonTooltip}</p></TooltipContent>}
          </Tooltip>
        </TooltipProvider>
      )}
      {customAddNewButton && <div className="min-w-0 max-w-full max-sm:w-full">{customAddNewButton}</div>}
      {buttonText && openModal && (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <AppButton data-testid="new-button" variant="default" className="group h-10 shrink-0 gap-2 px-5 py-0 font-medium" onClick={openModal}>
                {buttonIcon && <span className="transition-transform duration-200 group-hover:scale-110">{buttonIcon}</span>}
                {buttonText}
              </AppButton>
            </TooltipTrigger>
            {buttonTooltip && <TooltipContent><p>{buttonTooltip}</p></TooltipContent>}
          </Tooltip>
        </TooltipProvider>
      )}
    </>
  );

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchSubmit?.(searchValue ?? "");
  };
  const clearSearch = () => {
    onSearchChange?.({ target: { value: "" }, currentTarget: { value: "" } } as React.ChangeEvent<HTMLInputElement>);
    onSearchSubmit?.("");
  };

  return (
    <div>
      <AppCard className="rounded-2xl border-border/80 shadow-2xs">
        <AppCardContent className="space-y-3 py-4">
          {/* Title (left) + primary action (right): the New button never shares a row with search or filters */}
          {showTopRow && (
            <div className={cn("flex min-w-0 flex-wrap items-center justify-between gap-4", hasBodyBelowTitle && "border-b border-border/60 pb-3")}>
              <div className="flex min-w-0 items-center gap-2">
                {(back || isMobile) && (
                  <ActionButton size="icon" icon={<ArrowLeft className="h-4 w-4" />} tooltip="Back" onClick={() => router.back()} variant="ghost" />
                )}
                {title && <h1 className="truncate text-lg font-bold tracking-tight text-foreground">{title}</h1>}
              </div>
              {hasNew && <div className="flex min-w-0 max-w-full items-center gap-2 max-sm:w-full max-sm:[&>*]:min-w-0 max-sm:[&>*]:flex-1">{newButton}</div>}
            </div>
          )}

          {(onSearchChange || customSelect) && (
            <div className={cn("flex w-full min-w-0 flex-wrap items-end justify-start gap-3", customSelect && "lg:justify-end")}>
              {onSearchChange && (
                <form
                  role="search"
                  onSubmit={submit}
                  className={cn(
                    "flex min-w-0 flex-1 items-center",
                    customSelect ? "basis-[160px] lg:mr-auto lg:basis-[200px] lg:max-w-xs" : "w-full max-w-full lg:max-w-md"
                  )}
                >
                  <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <AppInput
                      type="text"
                      enterKeyHint="search"
                      placeholder={searchPlaceholder}
                      aria-label={searchPlaceholder}
                      className="h-10 min-w-0 w-full pl-9 pr-8 max-md:min-h-[44px]"
                      value={searchValue ?? ""}
                      onChange={onSearchChange}
                    />
                    {!!searchValue && (
                      <button
                        type="button"
                        aria-label={t("common.clear")}
                        data-testid="search-clear"
                        onClick={clearSearch}
                        className="absolute right-2 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </form>
              )}

              {customSelect && (
                <>
                  {/* below lg: toggle (+ Reset) next to the search row */}
                  <div className="flex shrink-0 items-center gap-2 lg:hidden">
                    <AppButton
                      type="button"
                      variant="outline"
                      data-testid="filters-toggle"
                      aria-expanded={open}
                      aria-controls={panelId}
                      className="h-10 gap-2 px-3 py-0"
                      onClick={() => setOpen(!open)}
                    >
                      <SlidersHorizontal className="h-4 w-4" />
                      <span>{t("common.filters")}</span>
                      {activeFilterCount > 0 && (
                        <span data-testid="filters-badge" className="rounded-full bg-primary px-1.5 text-xs font-semibold leading-5 text-primary-foreground">{activeFilterCount}</span>
                      )}
                      <ChevronDown className={cn("h-4 w-4 transition-transform duration-200", open && "rotate-180")} />
                    </AppButton>
                    {activeFilterCount > 0 && onClearFilters && (
                      <AppButton type="button" variant="ghost" data-testid="filters-reset" className="h-10 px-3 py-0" onClick={onClearFilters}>
                        {t("common.reset")}
                      </AppButton>
                    )}
                  </div>

                  {/* the filters: collapsible panel below lg, inline siblings on lg+ via lg:contents */}
                  <div
                    id={panelId}
                    data-testid="filters-panel"
                    data-open={open}
                    className={cn(
                      "grid w-full min-w-0 grid-cols-1 gap-3 rounded-xl border border-border/70 bg-muted/25 p-3.5 sm:grid-cols-2",
                      "lg:contents",
                      !open && "max-lg:hidden"
                    )}
                  >
                    {customSelect}
                    {activeFilterCount > 0 && onClearFilters && (
                      <AppButton type="button" variant="ghost" data-testid="filters-clear" className="hidden h-10 shrink-0 px-3 py-0 text-muted-foreground lg:inline-flex" onClick={onClearFilters}>
                        <X className="mr-1 h-4 w-4" />
                        {t("common.clearFilters")}
                      </AppButton>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {children && <div className="w-full">{children}</div>}
          {children1 && <div className="px-0 pb-0">{children1}</div>}
        </AppCardContent>

        {/* Tabs Section */}
        {tabs && (
          <div className="border-t border-border bg-muted/30 px-6">
            <div className="[&>*]:text-muted-foreground [&>*:hover]:text-foreground [&>*[data-state=active]]:border-primary [&>*[data-state=active]]:text-primary">
              {tabs}
            </div>
          </div>
        )}
      </AppCard>
    </div>
  );
};
