"use client";

/* Create / edit dialog shell for admin forms (translated titles, hints and buttons). */
import React from "react";
import { Pencil, Plus } from "lucide-react";
import { AppButton } from "@/components/custom/app-button";
import { AppModal, AppModalBody, AppModalFooter, AppModalHeader, AppModalIcon, type AppModalSize } from "@/components/custom/app-modal";
import { AppSkeleton } from "@/components/custom/app-skeleton";
import { useOptionalI18n } from "@/context/i18n-provider";

interface EntityFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  isCreate: boolean;
  /** Singular noun shown in titles (already translated), e.g. t("entities.category"). */
  entityName: string;
  isSubmitting: boolean;
  isDirty: boolean;
  isFetchingDetail?: boolean;
  error?: string | null;
  onSubmit: (e?: React.BaseSyntheticEvent) => void | Promise<void>;
  size?: AppModalSize;
  /** Replaces the default round icon badge. */
  icon?: React.ReactNode;
  title?: string;
  description?: string;
  /** Mode badge next to the title (defaults to "New" / "Editing"). */
  badge?: React.ReactNode;
  submitLabel?: string;
  cancelLabel?: string;
  className?: string;
  children: React.ReactNode;
}

/**
 * Create / edit dialog built on AppModal: Header (icon, title, description) + <form> wrapping scrollable Body and sticky Footer
 * (Cancel + Submit with spinner). Looks 1:1 like the detail and confirm modals.
 */
export function EntityFormModal({
  isOpen,
  onClose,
  isCreate,
  entityName,
  isSubmitting,
  isDirty,
  isFetchingDetail = false,
  error,
  onSubmit,
  size = "lg",
  icon,
  title,
  description,
  badge,
  submitLabel,
  cancelLabel,
  className,
  children,
}: EntityFormModalProps) {
  const { t } = useOptionalI18n();
  const canSubmit = !isSubmitting && (isCreate || isDirty);
  const hint = isSubmitting
    ? isCreate
      ? t("modal.creatingEntity", { entity: entityName })
      : t("modal.updatingEntity", { entity: entityName })
    : isDirty
      ? t("common.unsavedChanges")
      : isCreate
        ? undefined
        : t("common.noChanges");
  return (
    <AppModal open={isOpen} onClose={onClose} size={size} className={className}>
      <AppModalHeader
        title={title ?? t(isCreate ? "modal.createTitle" : "modal.updateTitle", { entity: entityName })}
        description={description ?? t(isCreate ? "modal.createDescription" : "modal.updateDescription", { entity: entityName })}
        leading={icon ?? <AppModalIcon tone={isCreate ? "primary" : "edit"}>{isCreate ? <Plus /> : <Pencil />}</AppModalIcon>}
        badge={
          badge ?? (
            <span
              className={`shrink-0 text-xs font-semibold uppercase tracking-wide ${isCreate ? "text-primary" : "text-amber-700 dark:text-amber-400"}`}
            >
              {isCreate ? t("common.badgeNew") : t("common.badgeEditing")}
            </span>
          )
        }
      />
      {!isCreate && isFetchingDetail ? (
        <AppModalBody>
          <div data-testid="form-loading" className="space-y-4">
            <AppSkeleton className="h-10 w-full" />
            <AppSkeleton className="h-10 w-full" />
            <AppSkeleton className="h-24 w-full" />
          </div>
        </AppModalBody>
      ) : (
        <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col" noValidate>
          <AppModalBody error={error}>{children}</AppModalBody>
          <AppModalFooter hint={hint}>
            <AppButton type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              {cancelLabel ?? t("common.cancel")}
            </AppButton>
            <AppButton
              type="submit"
              loading={isSubmitting}
              loadingText={isCreate ? t("common.creating") : t("common.updating")}
              disabled={!canSubmit}
            >
              {submitLabel ?? t(isCreate ? "modal.createSubmit" : "modal.updateSubmit", { entity: entityName })}
            </AppButton>
          </AppModalFooter>
        </form>
      )}
    </AppModal>
  );
}
