/** Custom pagination component (common area). */
"use client";

import { useCallback } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { AppButton } from "@/components/custom/app-button";
import { useOptionalI18n } from "@/context/i18n-provider";
import { scrollPageToTop } from "@/lib/scroll";

interface CustomPaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  className?: string;
  size?: "sm" | "md" | "lg";
}

export const CustomPagination: React.FC<CustomPaginationProps> = ({
  currentPage,
  totalPages,
  onPageChange,
  className = "",
  size = "md",
}) => {
  const sizeClasses = {
    sm: {
      button: "h-[var(--control-sm)] coarse:min-h-[var(--touch-target)] coarse:min-w-[var(--touch-target)] px-3 text-xs",
      icon: "h-3 w-3",
      pageButton:
        "h-[var(--control-sm)] min-w-[var(--control-sm)] coarse:min-h-[var(--touch-target)] coarse:min-w-[var(--touch-target)] text-xs",
    },
    md: {
      button: "h-[var(--control-md)] coarse:min-h-[var(--touch-target)] coarse:min-w-[var(--touch-target)] px-3 text-sm sm:px-4",
      icon: "h-4 w-4",
      pageButton:
        "h-[var(--control-md)] min-w-[var(--control-md)] coarse:min-h-[var(--touch-target)] coarse:min-w-[var(--touch-target)] text-sm",
    },
    lg: {
      button: "h-[var(--control-lg)] coarse:min-h-[var(--touch-target)] coarse:min-w-[var(--touch-target)] px-5 text-base",
      icon: "h-5 w-5",
      pageButton:
        "h-[var(--control-lg)] min-w-[var(--control-lg)] coarse:min-h-[var(--touch-target)] coarse:min-w-[var(--touch-target)] text-base",
    },
  };

  const { t } = useOptionalI18n();
  const classes = sizeClasses[size];

  const handlePreviousPage = useCallback(() => {
    if (currentPage > 1) {
      onPageChange(currentPage - 1);
      scrollPageToTop();
    }
  }, [currentPage, onPageChange]);

  const handleNextPage = useCallback(() => {
    if (currentPage < totalPages) {
      onPageChange(currentPage + 1);
      scrollPageToTop();
    }
  }, [currentPage, totalPages, onPageChange]);

  const getPaginationItems = useCallback((): (number | "ellipsis")[] => {
    const items: (number | "ellipsis")[] = [];

    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) {
        items.push(i);
      }
    } else {
      items.push(1);

      let start = Math.max(2, currentPage - 1);
      let end = Math.min(totalPages - 1, currentPage + 1);

      if (currentPage <= 3) {
        start = 2;
        end = 4;
      }

      if (currentPage >= totalPages - 2) {
        start = totalPages - 3;
        end = totalPages - 1;
      }

      if (start > 2) {
        items.push("ellipsis");
      }

      for (let i = start; i <= end; i++) {
        items.push(i);
      }

      if (end < totalPages - 1) {
        items.push("ellipsis");
      }

      items.push(totalPages);
    }

    return items;
  }, [currentPage, totalPages]);

  if (totalPages <= 1) {
    return null;
  }

  return (
    <div
      className={`flex flex-wrap items-center justify-center gap-1 py-4 sm:justify-end sm:gap-2 sm:px-4 lg:py-3 min-[1920px]:py-4 ${className}`}
    >
      {/* Previous Button */}
      <AppButton
        bare
        onClick={handlePreviousPage}
        disabled={currentPage === 1}
        className={` ${classes.button} flex items-center gap-2 rounded-xl border font-medium transition-all duration-200 ${
          currentPage === 1
            ? "cursor-not-allowed border-border text-muted-foreground opacity-50"
            : "hover:border-border-strong border-border text-foreground hover:bg-muted"
        } `}
      >
        <ChevronLeft className={classes.icon} />
        <span className="hidden sm:inline">{t("common.previous")}</span>
      </AppButton>

      {/* Page Numbers */}
      <div className="flex items-center gap-1">
        {getPaginationItems().map((item, index) => {
          if (item === "ellipsis") {
            return (
              <span key={`ellipsis-${index}`} className="px-2 text-muted-foreground">
                ...
              </span>
            );
          }

          return (
            <AppButton
              bare
              key={item}
              aria-current={currentPage === item ? "page" : undefined}
              onClick={() => {
                onPageChange(item);
                scrollPageToTop();
              }}
              className={` ${classes.pageButton} rounded-xl px-2 font-medium transition-all duration-200 ${
                currentPage === item
                  ? "bg-primary text-primary-foreground"
                  : "hover:border-border-strong border border-border text-foreground hover:bg-muted"
              } `}
            >
              {item}
            </AppButton>
          );
        })}
      </div>

      {/* Next Button */}
      <AppButton
        bare
        onClick={handleNextPage}
        disabled={currentPage === totalPages}
        className={` ${classes.button} flex items-center gap-2 rounded-xl border font-medium transition-all duration-200 ${
          currentPage === totalPages
            ? "cursor-not-allowed border-border text-muted-foreground opacity-50"
            : "hover:border-border-strong border-border text-foreground hover:bg-muted"
        } `}
      >
        <span className="hidden sm:inline">{t("common.next")}</span>
        <ChevronRight className={classes.icon} />
      </AppButton>
    </div>
  );
};
