/* Delete-confirmation state for list screens: which row is pending, and a handler that deletes it with toast feedback. */
"use client";

import { useState } from "react";
import { showToast } from "@/components/shared/common/show-toast";
import { getErrorMessage } from "@/lib/errors";

interface UseDeleteConfirmOptions<T> {
  /** Calls the service to delete the row. */
  remove: (row: T) => Promise<void>;
  /** Runs after a successful delete (e.g. drop the row from the list). */
  onDeleted: (row: T) => void;
  successMessage: string;
  failureMessage: string;
}

/** Tracks the row awaiting delete confirmation and performs the delete. */
export function useDeleteConfirm<T>({ remove, onDeleted, successMessage, failureMessage }: UseDeleteConfirmOptions<T>) {
  const [deleting, setDeleting] = useState<T | null>(null);

  const confirm = async () => {
    if (!deleting) return;

    try {
      await remove(deleting);
      showToast.success(successMessage);
      onDeleted(deleting);
    } catch (e) {
      showToast.error(getErrorMessage(e, failureMessage));
    } finally {
      setDeleting(null);
    }
  };

  return { deleting, setDeleting, confirm };
}
