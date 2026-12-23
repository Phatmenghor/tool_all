"use client";

/** Form header component (form field area). */
import React from "react";
import { AppDialogHeader, AppDialogTitle, AppDialogDescription } from "@/components/custom/app-dialog";
import { CustomAvatar } from "@/components/shared/avator/custom-avator";
import { Plus, Edit } from "lucide-react";
import { cn } from "@/lib/utils";

interface FormHeaderProps {
  title: string;
  description?: string;
  avatarName?: string;
  avatarImageUrl?: string;
  showAvatar?: boolean;
  isCreate?: boolean;
  className?: string;
}

export function FormHeader({
  title,
  description,
  avatarName,
  avatarImageUrl,
  showAvatar = true,
  isCreate = true,
  className,
}: FormHeaderProps) {
  // Determine icon based on mode
  const Icon = isCreate ? Plus : Edit;

  return (
    <AppDialogHeader className={cn("flex-shrink-0 border-b border-border/70 bg-muted/25 px-6 pb-4 pt-5", className)}>
      <div className="flex items-start gap-4">
        {/* Avatar or Icon - Left side */}
        {showAvatar ? (
          <CustomAvatar size="xl" name={avatarName} imageUrl={avatarImageUrl} />
        ) : (
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
            <Icon className="h-5 w-5" />
          </div>
        )}

        {/* Header Content */}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <AppDialogTitle className="text-lg font-semibold tracking-tight text-foreground">{title}</AppDialogTitle>
          {description && <AppDialogDescription className="text-xs text-muted-foreground sm:text-sm">{description}</AppDialogDescription>}
        </div>
      </div>
    </AppDialogHeader>
  );
}
