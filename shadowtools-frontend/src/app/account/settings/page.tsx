/* Account settings page for profile and password management. */
"use client";

import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AppBadge, AppButton, AppCard, AppCardContent, AppCardHeader, AppCardTitle } from "@/components/custom";
import { TextField } from "@/components/shared/form-field/text-field";
import { PasswordField } from "@/components/shared/form-field/password-field";
import { SubmitButton } from "@/components/shared/form-field/submid-button";
import { showToast } from "@/components/shared/common/show-toast";
import { getFieldError } from "@/utils/common/get-field-error";
import { useAuthState } from "@/redux/features/auth/store/state/auth-state";
import { changePasswordService, updateProfileService } from "@/redux/features/auth/store/thunks/auth-thunks";
import {
  ChangePasswordFormData,
  ProfileFormData,
  changePasswordSchema,
  profileSchema,
} from "@/redux/features/auth/store/models/schema/auth-schema";
import { dateTimeFormat } from "@/utils/date/date-time-format";

export default function ProfilePage() {
  const { currentUser, dispatch } = useAuthState();

  const profileForm = useForm<ProfileFormData>({
    resolver: zodResolver(profileSchema),
    defaultValues: { displayName: "", avatarUrl: "" },
    mode: "onChange",
  });
  const passwordForm = useForm<ChangePasswordFormData>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
    mode: "onChange",
  });

  useEffect(() => {
    if (currentUser) profileForm.reset({ displayName: currentUser.displayName, avatarUrl: currentUser.avatarUrl ?? "" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id, currentUser?.displayName]);

  const saveProfile = async (d: ProfileFormData) => {
    try {
      await dispatch(updateProfileService({ displayName: d.displayName, avatarUrl: d.avatarUrl || undefined })).unwrap();
      showToast.success("Profile updated");
      profileForm.reset(d);
    } catch (e) {
      showToast.error((e as string) || "Could not update profile");
    }
  };

  const changePassword = async (d: ChangePasswordFormData) => {
    try {
      await dispatch(changePasswordService({ currentPassword: d.currentPassword, newPassword: d.newPassword })).unwrap();
      showToast.success("Password changed");
      passwordForm.reset();
    } catch (e) {
      showToast.error((e as string) || "Could not change password");
    }
  };

  if (!currentUser) return null;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <AppBadge variant="secondary">{currentUser.role}</AppBadge>
      </div>

      <AppCard>
        <AppCardHeader><AppCardTitle className="text-base">Account</AppCardTitle></AppCardHeader>
        <AppCardContent>
          <form onSubmit={profileForm.handleSubmit(saveProfile)} className="space-y-4" noValidate>
            <div className="text-sm text-muted-foreground">
              {currentUser.email}
              {currentUser.lastLoginAt ? ` · last sign-in ${dateTimeFormat(currentUser.lastLoginAt)}` : ""}
            </div>
            <TextField control={profileForm.control} name="displayName" label="Name" placeholder="Enter your name" required error={getFieldError(profileForm.formState.errors.displayName)} />
            <TextField control={profileForm.control} name="avatarUrl" label="Avatar URL" type="url" placeholder="Enter your avatar URL" error={getFieldError(profileForm.formState.errors.avatarUrl)} />
            <div className="flex justify-end">
              <SubmitButton isSubmitting={profileForm.formState.isSubmitting} isDirty={profileForm.formState.isDirty} isCreate={false} updateText="Save profile" />
            </div>
          </form>
        </AppCardContent>
      </AppCard>

      <AppCard>
        <AppCardHeader><AppCardTitle className="text-base">Change password</AppCardTitle></AppCardHeader>
        <AppCardContent>
          <form onSubmit={passwordForm.handleSubmit(changePassword)} className="space-y-4" noValidate>
            <PasswordField control={passwordForm.control} name="currentPassword" label="Current password" placeholder="Enter your current password" required error={getFieldError(passwordForm.formState.errors.currentPassword)} />
            <PasswordField control={passwordForm.control} name="newPassword" label="New password" placeholder="Enter your new password" required error={getFieldError(passwordForm.formState.errors.newPassword)} />
            <PasswordField control={passwordForm.control} name="confirmPassword" label="Confirm new password" placeholder="Confirm your new password" required error={getFieldError(passwordForm.formState.errors.confirmPassword)} />
            <div className="flex justify-end">
              <AppButton type="submit" disabled={passwordForm.formState.isSubmitting || !passwordForm.formState.isDirty}>
                Change password
              </AppButton>
            </div>
          </form>
        </AppCardContent>
      </AppCard>
    </div>
  );
}
