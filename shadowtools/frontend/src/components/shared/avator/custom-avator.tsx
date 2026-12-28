"use client";

/** Custom avator component (avator area). */
import { useState, useRef } from "react";
import { useOptionalI18n } from "@/context/i18n-provider";
import { AppAvatar, AppAvatarFallback, AppAvatarImage } from "@/components/custom/app-avatar";
import { AppImage } from "@/components/custom/app-image";
import { AppDialog, AppDialogContent, AppDialogTrigger } from "@/components/custom/app-dialog";

interface CustomerAvatarProps {
  imageUrl?: string;
  name?: string;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}

/** Avatar that opens a larger preview on hover. */
export const CustomAvatar: React.FC<CustomerAvatarProps> = ({ imageUrl, name, size = "md", className = "" }) => {
  const { t } = useOptionalI18n();
  const [showPreview, setShowPreview] = useState(false);
  const [imageLoading, setImageLoading] = useState(true);
  const openTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const closeTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const justOpenedRef = useRef(false);

  const sizeClasses = {
    sm: { avatar: "h-8 w-8", indicator: "w-2 h-2" },
    md: { avatar: "h-10 w-10", indicator: "w-3 h-3" },
    lg: { avatar: "h-12 w-12", indicator: "w-3.5 h-3.5" },
    xl: { avatar: "h-16 w-16", indicator: "w-4 h-4" },
  };

  const fallbackText = name?.charAt(0)?.toUpperCase() || "B";

  // Image preview handlers
  const handleMouseEnter = () => {
    if (!imageUrl) return;

    // Clear any pending close timeout
    if (closeTimeoutRef.current) {
      clearTimeout(closeTimeoutRef.current);
    }

    // Set 600ms delay before opening
    openTimeoutRef.current = setTimeout(() => {
      setShowPreview(true);
      setImageLoading(true); // Reset loading state when opening
      justOpenedRef.current = true;

      // Reset the justOpened flag after 500ms to allow closing
      setTimeout(() => {
        justOpenedRef.current = false;
      }, 500);
    }, 600);
  };

  const handleMouseLeave = () => {
    // Don't close if modal just opened
    if (justOpenedRef.current) return;

    // Clear the open timeout if user leaves before 600ms
    if (openTimeoutRef.current) {
      clearTimeout(openTimeoutRef.current);
    }

    // Delay before closing to allow moving mouse to preview
    closeTimeoutRef.current = setTimeout(() => {
      setShowPreview(false);
    }, 4000);
  };

  const handlePreviewMouseEnter = () => {
    // Clear close timeout when hovering preview
    if (closeTimeoutRef.current) {
      clearTimeout(closeTimeoutRef.current);
    }
  };

  return (
    <AppDialog open={showPreview} onOpenChange={setShowPreview}>
      <AppDialogTrigger asChild>
        <div onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseLeave} className="inline-block">
          <AppAvatar
            className={`${
              sizeClasses[size].avatar
            } border-2 border-background shadow-sm transition-all group-hover:border-primary/30 dark:border-card ${
              imageUrl ? "cursor-pointer hover:scale-110" : ""
            } ${className}`}
          >
            <AppAvatarImage src={imageUrl || ""} alt={name || t("common.user")} />
            <AppAvatarFallback className="bg-primary/10 font-medium text-primary dark:bg-primary/20">{fallbackText}</AppAvatarFallback>
          </AppAvatar>
        </div>
      </AppDialogTrigger>

      {/* Large Preview */}
      {imageUrl && (
        <AppDialogContent
          className="max-w-fit border-none bg-transparent p-0 shadow-none"
          onMouseEnter={handlePreviewMouseEnter}
          onMouseLeave={handleMouseLeave}
        >
          <div className="relative rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-2xl">
            <div className="flex flex-col items-center gap-4">
              {/* Loading spinner */}
              {imageLoading && (
                <div className="absolute inset-0 z-10 flex items-center justify-center rounded-2xl bg-card/80">
                  <div className="flex flex-col items-center gap-3">
                    <div className="h-12 w-12 animate-spin motion-reduce:animate-none rounded-full border-4 border-primary/30 border-t-primary"></div>
                    <p className="text-sm text-muted-foreground">{t("common.loadingImage")}</p>
                  </div>
                </div>
              )}

              <AppImage
                src={imageUrl}
                alt={name || t("common.user")}
                size="o"
                objectFit="contain"
                className="max-h-[70vh] w-auto max-w-[70vw] rounded-lg"
                onLoad={() => setImageLoading(false)}
                onError={() => setImageLoading(false)}
              />
              <p className="text-center text-lg font-medium text-foreground">{name || t("common.user")}</p>
            </div>
          </div>
        </AppDialogContent>
      )}
    </AppDialog>
  );
};
