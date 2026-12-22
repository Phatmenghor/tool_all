"use client";

/** Delete confirmation modal component (modal area). */
import { ConfirmModal } from "./confirm-modal";

interface DeleteConfirmationDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onDelete: () => Promise<void>;
  title: string;
  description: string;
  itemName?: string;
  isSubmitting?: boolean;
  variant?: "default" | "critical";
  requireConfirmation?: boolean;
  confirmationText?: string;
  errorMessage?: string;
}

/** Delete confirmation: a ConfirmModal with the destructive button, "Deleting..." loading state and optional typed confirmation. */
export function DeleteConfirmationModal({
  isOpen,
  onClose,
  onDelete,
  title,
  description,
  itemName,
  isSubmitting = false,
  variant = "default",
  requireConfirmation = false,
  confirmationText = "DELETE",
  errorMessage,
}: DeleteConfirmationDialogProps) {
  const critical = variant === "critical";
  return (
    <ConfirmModal
      isOpen={isOpen}
      onClose={onClose}
      onConfirm={onDelete}
      title={title}
      description={critical ? `${description} This action cannot be undone.` : description}
      itemName={itemName}
      variant={critical ? "danger" : "warning"}
      destructive
      confirmLabel={critical ? "Delete permanently" : "Delete"}
      loadingText="Deleting..."
      isSubmitting={isSubmitting}
      requireConfirmation={requireConfirmation}
      confirmationText={confirmationText}
      errorMessage={errorMessage}
    />
  );
}
