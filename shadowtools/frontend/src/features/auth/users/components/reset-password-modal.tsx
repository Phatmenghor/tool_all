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
import { useOptionalI18n } from "@/context/i18n-provider";
import { getErrorMessage } from "@/lib/errors";

export function ResetPasswordModal({ user, onClose }: { user: AdminUserResponseModel | null; onClose: () => void }) {
  const { t } = useOptionalI18n();
  const dispatch = useAppDispatch();
  const [busy, setBusy] = useState(false);
  const [newPassword, setNewPassword] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    setNewPassword(null);
    setCopied(false);
  }, [user?.id]);

  if (!user) return null;

  const reset = async () => {
    setBusy(true);
    try {
      setNewPassword(await dispatch(resetUserPasswordService(user.id)).unwrap());
      showToast.success(t("admin.users.resetDone", { name: user.fullName }));
    } catch (e) {
      showToast.error(getErrorMessage(e, t("admin.users.resetFailed")));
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
        title={t("admin.users.reset")}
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
            <p className="text-sm text-muted-foreground">{t("admin.users.resetShare")}</p>
            <DetailSection title={t("admin.users.newPassword")}>
              <div className="flex items-center justify-between gap-3 py-3">
                <code className="text-lg font-semibold tracking-wider">{newPassword}</code>
                <AppButton type="button" variant="outline" size="sm" onClick={copy} leftIcon={copied ? <Check /> : <Copy />}>
                  {copied ? t("admin.users.copied") : t("admin.users.copy")}
                </AppButton>
              </div>
            </DetailSection>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm">{t("admin.users.resetIntro", { name: user.fullName })}</p>
            <DetailSection title={t("admin.users.user")}>
              <DetailItem label={t("admin.users.name")} value={user.fullName} />
              <DetailItem label={t("admin.common.email")} value={user.email} />
            </DetailSection>
          </div>
        )}
      </AppModalBody>
      <AppModalFooter>
        <AppButton type="button" variant="outline" onClick={onClose} disabled={busy}>
          {newPassword ? t("admin.common.done") : t("admin.common.cancel")}
        </AppButton>
        {!newPassword && (
          <AppButton type="button" onClick={reset} loading={busy} leftIcon={<KeyRound />}>
            {t("admin.users.reset")}
          </AppButton>
        )}
      </AppModalFooter>
    </AppModal>
  );
}
