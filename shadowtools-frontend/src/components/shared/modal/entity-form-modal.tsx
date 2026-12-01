"use client";

import React from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import Loading from "@/components/shared/common/loading";
import { CancelButton } from "@/components/shared/form-field/cancel-button";
import { SubmitButton } from "@/components/shared/form-field/submid-button";
import { FormHeader } from "@/components/shared/form-field/form-header";
import { FormBody } from "@/components/shared/form-field/form-body";
import { FormFooter } from "@/components/shared/form-field/form-footer";
import { cn } from "@/lib/utils";

interface EntityFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  isCreate: boolean;
  /** Singular noun shown in titles, e.g. "category". */
  entityName: string;
  isSubmitting: boolean;
  isDirty: boolean;
  isFetchingDetail?: boolean;
  error?: string | null;
  onSubmit: (e?: React.BaseSyntheticEvent) => void | Promise<void>;
  className?: string;
  children: React.ReactNode;
}

/**
 * Create/edit dialog shell composed from E_MENU's form-field pieces (FormHeader / FormBody / FormFooter /
 * CancelButton / SubmitButton). Every entity modal in E_MENU repeats this exact structure; here it lives once.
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
  className,
  children,
}: EntityFormModalProps) {
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className={cn(
          "max-w-2xl max-h-[92vh] p-0 gap-0 flex flex-col overflow-hidden rounded-[20px] border border-border bg-card text-card-foreground shadow-2xl transition-all",
          className
        )}
      >
        <FormHeader
          title={isCreate ? `Create new ${entityName}` : `Update ${entityName}`}
          description={isCreate ? `Fill out the form to create a new ${entityName}` : `Update the ${entityName} information below`}
          showAvatar={false}
          isCreate={isCreate}
        />

        {!isCreate && isFetchingDetail ? (
          <div className="p-6 flex items-center justify-center min-h-[240px] flex-1">
            <Loading />
          </div>
        ) : (
          <form onSubmit={onSubmit} className="flex flex-col flex-1 overflow-hidden">
            <FormBody>
              {error && (
                <div className="p-4 bg-destructive/10 border border-destructive rounded-lg" role="alert">
                  <p className="text-sm text-destructive font-medium">{error}</p>
                </div>
              )}
              {children}
            </FormBody>
            <FormFooter
              isSubmitting={isSubmitting}
              isDirty={isDirty}
              isCreate={isCreate}
              createMessage={`Creating ${entityName}...`}
              updateMessage={`Updating ${entityName}...`}
            >
              <CancelButton onClick={onClose} disabled={isSubmitting} />
              <SubmitButton
                isSubmitting={isSubmitting}
                isDirty={isDirty}
                isCreate={isCreate}
                createText={`Create ${entityName}`}
                updateText={`Update ${entityName}`}
              />
            </FormFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
