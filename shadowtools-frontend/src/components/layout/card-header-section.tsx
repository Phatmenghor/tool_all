/* Admin page header card with search input, filter selects, and action buttons at uniform h-9 height. */
"use client";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Search, ArrowLeft } from "lucide-react";
import React from "react";
import { AppButton, AppCard, AppCardContent, AppInput, AppLink } from "@/components/custom";
import { useRouter } from "next/navigation";
import { useIsMobile } from "@/redux/store/use-mobile";
import { ActionButton } from "../button/action-button";

interface BreadcrumbItemType {
  label: string;
  href?: string;
}

interface CardHeaderSectionProps {
  breadcrumbs?: BreadcrumbItemType[];
  title?: string;
  searchPlaceholder?: string;
  searchValue?: string;
  onSearchChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  buttonText?: string;
  buttonIcon?: React.ReactNode;
  buttonTooltip?: string;
  customAddNewButton?: React.ReactNode;
  buttonHref?: string;
  back?: boolean;
  openModal?: () => void;
  customSelect?: React.ReactNode;
  tabs?: React.ReactNode;
  children?: React.ReactNode;
  children1?: React.ReactNode;
}

export const CardHeaderSection: React.FC<CardHeaderSectionProps> = ({
  breadcrumbs,
  title,
  searchPlaceholder = "Search...",
  searchValue,
  customAddNewButton,
  onSearchChange,
  buttonText,
  buttonTooltip,
  children1,
  buttonIcon,
  children,
  back,
  buttonHref,
  openModal,
  customSelect,
  tabs,
}) => {
  const router = useRouter();
  const isMobile = useIsMobile();
  const hasRightActions = !!(
    customSelect ||
    (buttonText && buttonHref) ||
    children ||
    customAddNewButton ||
    (buttonText && openModal)
  );

  return (
    <div>
      <AppCard className="rounded-2xl border-border/80 shadow-2xs">
        <AppCardContent className={customSelect ? "space-y-2 py-4" : "space-y-4 py-4"}>
          {/* Title Section with Back Button */}
          {(back || isMobile || title) && (
            <div className="flex items-center gap-2">
              {(back || isMobile) && (
                <ActionButton
                  size="icon"
                  icon={<ArrowLeft className="h-4 w-4" />}
                  tooltip="Back"
                  onClick={() => router.back()}
                  variant="ghost"
                />
              )}

              {title && (
                <h1 className="text-lg font-bold tracking-tight text-foreground">{title}</h1>
              )}
            </div>
          )}

          {/* Search and Actions Section */}
          <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
            {/* Search input */}
            {onSearchChange && (
              <div className="flex w-full lg:w-[380px] items-center gap-2">
                <div className="relative w-full group">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                  <AppInput
                    type="search"
                    placeholder={searchPlaceholder}
                    className="h-9 pl-10 w-full transition-all duration-200"
                    value={searchValue}
                    onChange={onSearchChange}
                  />
                </div>
              </div>
            )}

            {/* Right side actions */}
            {hasRightActions && (
              <div className="flex flex-wrap items-end gap-2.5 w-full lg:w-auto">
                {customSelect && <div className="flex items-end">{customSelect}</div>}

                {buttonText && buttonHref && (
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <AppLink href={buttonHref}>
                          <AppButton className="h-9 gap-2 px-4">
                            {buttonIcon && (
                              <span className="transition-transform duration-200 group-hover:scale-110">
                                {buttonIcon}
                              </span>
                            )}
                            {buttonText}
                          </AppButton>
                        </AppLink>
                      </TooltipTrigger>
                      {buttonTooltip && (
                        <TooltipContent>
                          <p>{buttonTooltip}</p>
                        </TooltipContent>
                      )}
                    </Tooltip>
                  </TooltipProvider>
                )}

                {children && (
                  <div className="w-full">{children}</div>
                )}

                {customAddNewButton && <div>{customAddNewButton}</div>}

                {buttonText && openModal && (
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <AppButton
                          variant="default"
                          className="h-9 flex gap-2 px-4 font-medium transition-all duration-200 group"
                          onClick={openModal}
                        >
                          {buttonIcon && (
                            <span className="transition-transform duration-200 group-hover:scale-110">
                              {buttonIcon}
                            </span>
                          )}
                          {buttonText}
                        </AppButton>
                      </TooltipTrigger>
                      {buttonTooltip && (
                        <TooltipContent>
                          <p>{buttonTooltip}</p>
                        </TooltipContent>
                      )}
                    </Tooltip>
                  </TooltipProvider>
                )}
              </div>
            )}
          </div>
          {children1 && (
            <div className="px-0 pb-0">{children1}</div>
          )}
        </AppCardContent>

        {/* Tabs Section */}
        {tabs && (
          <div className="border-t border-border px-6 bg-muted/30">
            <div className="[&>*]:text-muted-foreground [&>*:hover]:text-foreground [&>*[data-state=active]]:text-primary [&>*[data-state=active]]:border-primary">
              {tabs}
            </div>
          </div>
        )}
      </AppCard>
    </div>
  );
};
