/* Upload an avatar / cover image and save its URL on the profile. */
"use client";

import { useState } from "react";
import { useOptionalI18n } from "@/context/i18n-provider";
import { showToast } from "@/components/shared/common/show-toast";
import { useAuthState } from "@/features/auth/store/state/auth-state";
import { updateProfileService } from "@/features/auth/store/thunks/auth-thunks";
import { uploadImage, validateImage } from "@/features/files";

/** Which profile image is being uploaded. */
export type ProfileImageKind = "avatarUrl" | "coverUrl";

/** Hook that uploads an avatar or cover image and reports progress. */
export function useProfileImages() {
  const { dispatch } = useAuthState();
  const { t } = useOptionalI18n();
  const [busy, setBusy] = useState<ProfileImageKind | null>(null);
  const [progress, setProgress] = useState<number>(0);

  const change = async (kind: ProfileImageKind, file?: File | null) => {
    if (!file) return;
    const problem = validateImage(file);
    if (problem) return showToast.error(problem);
    setBusy(kind);
    setProgress(1);
    try {
      const uploaded = await uploadImage(file, (pct) => setProgress(Math.min(95, pct)));
      await dispatch(updateProfileService({ [kind]: uploaded.path })).unwrap();
      setProgress(100);
      showToast.success(t(kind === "avatarUrl" ? "profile.photoUpdated" : "profile.coverUpdated"));
    } catch (e) {
      showToast.error((e as string) || t("profile.uploadFailed"));
    } finally {
      setBusy(null);
      setProgress(0);
    }
  };

  return { busy, progress, change };
}
