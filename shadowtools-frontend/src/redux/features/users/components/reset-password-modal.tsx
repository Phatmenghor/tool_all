/* Confirm + run "reset password to the default" for a user. Shows the default password after success. */
"use client";

import { useEffect, useState } from "react";
import { Check, Copy, KeyRound } from "lucide-react";
import { AppButton } from "@/components/custom/app-button";
import { DetailItem, DetailModal, DetailSection } from "@/components/shared/modal/detail-modal";
import { showToast } from "@/components/shared/common/show-toast";
import { ProfileAvatar } from "@/components/profile/profile-parts";
import { useAppDispatch } from "@/redux/store";
import { resetUserPasswordService } from "../store/thunks/users-thunks";
import type { AdminUserResponseModel } from "../store/models/response/users-response";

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
      showToast.success(`Password reset for ${user.displayName}`);
    } catch (e) {
      showToast.error((e as string) || "Could not reset the password");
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
    <DetailModal
      isOpen
      onClose={onClose}
      title="Reset password"
      description={user.email}
      size="md"
      leading={<ProfileAvatar name={user.displayName} src={user.avatarUrl} className="h-10 w-10" />}
      closeLabel={newPassword ? "Done" : "Cancel"}
      primary={
        !newPassword ? (
          <AppButton type="button" onClick={reset} loading={busy} leftIcon={<KeyRound />}>
            Reset password
          </AppButton>
        ) : undefined
      }
    >
      {newPassword ? (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">The password was reset. Share it with the user and ask them to change it after signing in.</p>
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
            This sets <span className="font-semibold">{user.displayName}</span>&apos;s password to the <span className="font-semibold">default password</span>. Their current password will stop working immediately.
          </p>
          <DetailSection title="User">
            <DetailItem label="Name" value={user.displayName} />
            <DetailItem label="Email" value={user.email} />
          </DetailSection>
        </div>
      )}
    </DetailModal>
  );
}
