/* Confirm + run "reset password to the default" for a user. Shows the default password after success. */
"use client";

import { useEffect, useState } from "react";
import { Check, Copy, KeyRound } from "lucide-react";
import { AppButton } from "@/components/custom/app-button";
import { DetailItem, DetailSection } from "@/components/shared/modal/detail-modal";
import { showToast } from "@/components/shared/common/show-toast";
import { AppModal, AppModalBody, AppModalFooter, AppModalHeader, AppModalIcon } from "@/components/custom/app-modal";
import { useAppDispatch } from "@/redux/store";
import { resetUserPasswordService } from "../store/thunks/users-thunks";
import type { AdminUserResponseModel } from "../store/models/response/users-response";
import { getErrorMessage } from "@/lib/errors";

export function ResetPasswordModal({ user, onClose }: { user: AdminUserResponseModel | null; onClose: () => void }) {
  const dispatch = useAppDispatch();
  const [busy, setBusy] = useState(false);
  const [newPassword, setNewPassword] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setNewPassword(null);
    setCopied(false);
  }, [user?.id]);

  if (!user) return null;

  const reset = async () => {
    setBusy(true);
    try {
      setNewPassword(await dispatch(resetUserPasswordService(user.id)).unwrap());
      showToast.success(`Password reset for ${user.fullName}`);
    } catch (e) {
      showToast.error(getErrorMessage(e, "Could not reset the password"));
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!newPassword) return;
    try {
      await navigator.clipboard.writeText(newPassword);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable */
    }
  };

  return (
    <AppModal open onClose={onClose} size="md">
      <AppModalHeader
        title="Reset password"
        description={user.email}
        leading={
          newPassword ? (
            <AppModalIcon tone="primary">
              <KeyRound />
            </AppModalIcon>
          ) : (
            <AppModalIcon tone="warning">
              <KeyRound />
            </AppModalIcon>
          )
        }
      />
      <AppModalBody>
        {newPassword ? (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              The password was reset. Share it with the user and ask them to change it after signing in.
            </p>
            <DetailSection title="New password">
              <div className="flex items-center justify-between gap-3 py-3">
                <code className="text-lg font-semibold tracking-wider">{newPassword}</code>
                <AppButton type="button" variant="outline" size="sm" onClick={copy} leftIcon={copied ? <Check /> : <Copy />}>
                  {copied ? "Copied" : "Copy"}
                </AppButton>
              </div>
            </DetailSection>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm">
              This sets <span className="font-semibold">{user.fullName}</span>&apos;s password to the{" "}
              <span className="font-semibold">default password</span>. Their current password will stop working immediately.
            </p>
            <DetailSection title="User">
              <DetailItem label="Name" value={user.fullName} />
              <DetailItem label="Email" value={user.email} />
            </DetailSection>
          </div>
        )}
      </AppModalBody>
      <AppModalFooter>
        <AppButton type="button" variant="outline" onClick={onClose} disabled={busy}>
          {newPassword ? "Done" : "Cancel"}
        </AppButton>
        {!newPassword && (
          <AppButton type="button" onClick={reset} loading={busy} leftIcon={<KeyRound />}>
            Reset password
          </AppButton>
        )}
      </AppModalFooter>
    </AppModal>
  );
}
