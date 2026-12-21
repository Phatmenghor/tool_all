/* Upload an avatar / cover image and save its URL on the profile. */
"use client";

import { useState } from "react";
import { showToast } from "@/components/shared/common/show-toast";
import { useAuthState } from "@/redux/features/auth/store/state/auth-state";
import { updateProfileService } from "@/redux/features/auth/store/thunks/auth-thunks";
import { uploadImage, validateImage } from "@/lib/files";

export type ProfileImageKind = "avatarUrl" | "coverUrl";

export function useProfileImages() {
  const { dispatch } = useAuthState();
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
      showToast.success(kind === "avatarUrl" ? "Profile photo updated" : "Cover photo updated");
    } catch (e) {
      showToast.error((e as string) || "Could not upload the image");
    } finally {
      setBusy(null);
      setProgress(0);
    }
  };

  return { busy, progress, change };
}
