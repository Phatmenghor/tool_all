/* Profile information (left) + password (right). Each card has a clean VIEW mode and an EDIT mode.
 * Shared by the customer profile and the admin profile pages. */
"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil } from "lucide-react";
import { AppButton } from "@/components/custom";
import { AUTH_FORM } from "@/components/auth/auth-styles";
import { FORM_GRID } from "@/components/shared/form-field/form-grid";
import { TextField } from "@/components/shared/form-field/text-field";
import { PasswordField } from "@/components/shared/form-field/password-field";
import { DateField } from "@/components/shared/form-field/date-field";
import { showToast } from "@/components/shared/common/show-toast";
import { AppLabel } from "@/components/custom/app-label";
import { AppTextarea } from "@/components/custom/app-textarea";
import { getFieldError } from "@/utils/common/get-field-error";
import { useAuthState } from "@/features/auth/store/state/auth-state";
import { Pill, SignInPill, useSignInRows } from "@/components/profile/sign-in-badges";
import { useOptionalI18n } from "@/context/i18n-provider";
import { changePasswordService, getProfileService, updateProfileService } from "@/features/auth/store/thunks/auth-thunks";
import {
  ChangePasswordFormData,
  ProfileFormData,
  changePasswordSchema,
  setPasswordSchema,
  profileSchema,
} from "@/features/auth/store/models/schema/auth-schema";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import { getErrorMessage } from "@/lib/errors";
import { toIntlLocale, type Locale } from "@/i18n";

function Card({ title, hint, action, children }: { title: string; hint?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="title-section">{title}</h2>
          {hint && <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>}
        </div>
        {action}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function EditButton({ onClick, label }: { onClick: () => void; label?: string }) {
  const { t } = useOptionalI18n();
  return (
    <AppButton type="button" variant="outline" size="sm" className="shrink-0 gap-1.5 rounded-full" onClick={onClick}>
      <Pencil className="h-3.5 w-3.5" />
      {label ?? t("profile.form.edit")}
    </AppButton>
  );
}

function Row({ label, value }: { label: string; value?: ReactNode }) {
  const { t } = useOptionalI18n();
  const empty = value === null || value === undefined || value === "";
  return (
    <div className="grid gap-0.5 border-b border-border/60 py-3 text-sm last:border-0 sm:grid-cols-[9rem_1fr] sm:gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={empty ? "text-muted-foreground" : "min-w-0 break-words font-medium"}>{empty ? t("admin.common.notSet") : value}</dd>
    </div>
  );
}

const fmtDate = (v: string | null | undefined, locale: Locale) =>
  v ? new Date(v + "T00:00:00").toLocaleDateString(toIntlLocale(locale), { day: "numeric", month: "long", year: "numeric" }) : null;

/** Summary of sign-in method, email, Google and password status. */
export function SignInSecuritySummary({ user }: { user: NonNullable<ReturnType<typeof useAuthState>["currentUser"]> }) {
  const r = useSignInRows(user);
  return (
    <dl data-testid="signin-security">
      <Row label={r.t("signIn.method")} value={<SignInPill user={user} />} />
      <Row
        label={r.t("signIn.emailStatus")}
        value={
          <Pill tone={r.verified ? "ok" : "warn"} testId="email-status">
            {r.verified ? r.t("signIn.verified") : r.t("signIn.unverified")}
          </Pill>
        }
      />
      <Row
        label={r.t("signIn.googleAccount")}
        value={
          <Pill tone={r.linked ? "ok" : "muted"} testId="google-status">
            {r.linked ? r.t("signIn.connected") : r.t("signIn.notConnected")}
          </Pill>
        }
      />
      <Row
        label={r.t("signIn.password")}
        value={
          <Pill tone={r.hasPassword ? "ok" : "warn"} testId="password-status">
            {r.hasPassword ? r.t("signIn.passwordSet") : r.t("signIn.passwordNone")}
          </Pill>
        }
      />
    </dl>
  );
}

/** Profile information and password cards (view and edit modes). */
export function ProfileForms() {
  const { currentUser, dispatch } = useAuthState();
  const [editInfo, setEditInfo] = useState(false);
  const [editPassword, setEditPassword] = useState(false);
  const { t, locale } = useOptionalI18n();
  // Google-only accounts have no password yet: they set a first one without a "current password"
  const hasPassword = currentUser?.hasPassword !== false;

  const profileForm = useForm<ProfileFormData>({
    resolver: zodResolver(profileSchema),
    defaultValues: { fullName: "", description: "", jobTitle: "", location: "", phoneNumber: "", website: "", birthDate: "" },
    mode: "onChange",
  });
  const description = useWatch({ control: profileForm.control, name: "description" });
  const passwordForm = useForm<ChangePasswordFormData>({
    resolver: (values, context, options) =>
      (zodResolver(hasPassword ? changePasswordSchema : setPasswordSchema) as unknown as Resolver<ChangePasswordFormData>)(
        values,
        context,
        options,
      ),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
    mode: "onChange",
  });

  const resetInfo = () => {
    if (!currentUser) return;
    profileForm.reset({
      fullName: currentUser.fullName,
      description: currentUser.description ?? "",
      jobTitle: currentUser.jobTitle ?? "",
      location: currentUser.location ?? "",
      phoneNumber: currentUser.phoneNumber ?? "",
      website: currentUser.website ?? "",
      birthDate: currentUser.birthDate ?? "",
    });
  };

  useEffect(() => {
    if (!editInfo) resetInfo();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `resetInfo` reads the current user; it runs when the user or the edit mode changes
  }, [currentUser, editInfo]);

  const saveProfile = async (d: ProfileFormData) => {
    try {
      await dispatch(
        updateProfileService({
          fullName: d.fullName,
          description: d.description ?? "",
          jobTitle: d.jobTitle ?? "",
          location: d.location ?? "",
          phoneNumber: d.phoneNumber ?? "",
          website: d.website ?? "",
          birthDate: d.birthDate || undefined,
        }),
      ).unwrap();
      showToast.success(t("profile.form.updated"));
      setEditInfo(false);
    } catch (e) {
      showToast.error(getErrorMessage(e, t("profile.form.updateFailed")));
    }
  };

  const changePassword = async (d: ChangePasswordFormData) => {
    try {
      await dispatch(
        changePasswordService(
          hasPassword ? { currentPassword: d.currentPassword, newPassword: d.newPassword } : { newPassword: d.newPassword },
        ),
      ).unwrap();
      showToast.success(hasPassword ? t("profile.form.passwordChanged") : t("auth.passwordSet"));
      if (!hasPassword) await dispatch(getProfileService());
      passwordForm.reset();
      setEditPassword(false);
    } catch (e) {
      showToast.error(getErrorMessage(e, t("profile.form.changeFailed")));
    }
  };

  if (!currentUser) return null;
  const descErrKey = profileForm.formState.errors.description?.message;
  const descErr = descErrKey ? t(descErrKey) : undefined;
  const dirty = profileForm.formState.isDirty;
  const submitOnCtrlEnter = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) profileForm.handleSubmit(saveProfile)();
  };

  return (
    <div className="grid items-start gap-6 md:grid-cols-2">
      {/* ───── Information ───── */}
      <Card
        title={t("profile.form.information")}
        hint={editInfo ? t("profile.form.editHint") : undefined}
        action={!editInfo ? <EditButton onClick={() => setEditInfo(true)} /> : undefined}
      >
        {editInfo ? (
          <form onSubmit={profileForm.handleSubmit(saveProfile)} className="space-y-4" noValidate>
            <TextField
              control={profileForm.control}
              name="fullName"
              label={t("profile.form.name")}
              placeholder={t("profile.form.namePh")}
              required
              error={getFieldError(profileForm.formState.errors.fullName)}
            />
            <div className="space-y-1.5">
              <AppLabel>{t("profile.form.email")}</AppLabel>
              <p className="rounded-xl bg-muted/60 px-3 py-2.5 text-sm">{currentUser.email}</p>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <TextField
                control={profileForm.control}
                name="jobTitle"
                label={t("profile.form.jobTitle")}
                placeholder={t("profile.form.jobTitlePh")}
                error={getFieldError(profileForm.formState.errors.jobTitle)}
              />
              <TextField
                control={profileForm.control}
                name="location"
                label={t("profile.form.location")}
                placeholder={t("profile.form.locationPh")}
                error={getFieldError(profileForm.formState.errors.location)}
              />
              <TextField
                control={profileForm.control}
                name="phoneNumber"
                label={t("profile.form.phone")}
                type="tel"
                placeholder={t("profile.form.phonePh")}
                error={getFieldError(profileForm.formState.errors.phoneNumber)}
              />
              <DateField
                control={profileForm.control}
                name="birthDate"
                label={t("profile.form.birthday")}
                placeholder={t("profile.form.birthdayPh")}
                max={new Date().toISOString().slice(0, 10)}
                error={getFieldError(profileForm.formState.errors.birthDate)}
              />
            </div>
            <TextField
              control={profileForm.control}
              name="website"
              label={t("profile.form.website")}
              type="url"
              placeholder={t("profile.form.websitePh")}
              error={getFieldError(profileForm.formState.errors.website)}
            />
            <div className="space-y-1.5">
              <AppLabel htmlFor="description">{t("profile.form.description")}</AppLabel>
              <AppTextarea
                id="description"
                rows={4}
                maxLength={500}
                placeholder={t("profile.form.descriptionPh")}
                className="rounded-xl"
                onKeyDown={submitOnCtrlEnter}
                {...profileForm.register("description")}
              />
              <div className="flex justify-between text-xs text-muted-foreground">
                <span className="text-destructive">{descErr}</span>
                <span>{(description ?? "").length}/500</span>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <AppButton type="button" variant="secondary" onClick={() => setEditInfo(false)} disabled={profileForm.formState.isSubmitting}>
                {t("common.cancel")}
              </AppButton>
              <AppButton type="submit" loading={profileForm.formState.isSubmitting} disabled={!dirty}>
                {t("profile.form.save")}
              </AppButton>
            </div>
          </form>
        ) : (
          <dl>
            <Row label={t("profile.form.name")} value={currentUser.fullName} />
            <Row label={t("profile.form.email")} value={currentUser.email} />
            <Row label={t("profile.form.jobTitle")} value={currentUser.jobTitle} />
            <Row label={t("profile.form.location")} value={currentUser.location} />
            <Row label={t("profile.form.phone")} value={currentUser.phoneNumber} />
            <Row label={t("profile.form.birthday")} value={fmtDate(currentUser.birthDate, locale)} />
            <Row
              label={t("profile.form.website")}
              value={
                currentUser.website ? (
                  <a href={currentUser.website} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                    {currentUser.website}
                  </a>
                ) : null
              }
            />
            <Row
              label={t("profile.form.description")}
              value={currentUser.description ? <span className="whitespace-pre-line">{currentUser.description}</span> : null}
            />
            <Row label={t("profile.form.role")} value={currentUser.roleName ?? currentUser.role} />
            <Row label={t("profile.form.memberSince")} value={currentUser.createdAt ? dateTimeFormat(currentUser.createdAt) : null} />
            <Row label={t("profile.form.lastSignIn")} value={currentUser.lastLoginAt ? dateTimeFormat(currentUser.lastLoginAt) : null} />
          </dl>
        )}
      </Card>

      {/* ───── Sign-in & Security ───── */}
      {currentUser && (
        <Card title={t("signIn.title")}>
          <SignInSecuritySummary user={currentUser} />
        </Card>
      )}

      {/* ───── Password ───── */}
      <Card
        title={hasPassword ? t("profile.form.password") : t("auth.setPassword")}
        hint={editPassword ? t("profile.form.passwordHint") : hasPassword ? undefined : t("auth.setPasswordHint")}
        action={
          !editPassword ? (
            <EditButton onClick={() => setEditPassword(true)} label={hasPassword ? t("profile.form.change") : t("auth.setPassword")} />
          ) : undefined
        }
      >
        {editPassword ? (
          <form onSubmit={passwordForm.handleSubmit(changePassword)} className={AUTH_FORM} noValidate>
            {hasPassword && (
              <PasswordField
                control={passwordForm.control}
                name="currentPassword"
                hideRequiredMark
                label={t("profile.form.currentPassword")}
                placeholder={t("profile.form.currentPasswordPh")}
                required
                error={getFieldError(passwordForm.formState.errors.currentPassword)}
              />
            )}
            <div className={FORM_GRID}>
              <PasswordField
                control={passwordForm.control}
                name="newPassword"
                hideRequiredMark
                label={t("profile.form.newPassword")}
                placeholder={t("profile.form.newPasswordPh")}
                required
                error={getFieldError(passwordForm.formState.errors.newPassword)}
              />
              <PasswordField
                control={passwordForm.control}
                name="confirmPassword"
                hideRequiredMark
                label={t("profile.form.confirmPassword")}
                placeholder={t("profile.form.confirmPasswordPh")}
                required
                error={getFieldError(passwordForm.formState.errors.confirmPassword)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <AppButton
                type="button"
                variant="secondary"
                onClick={() => {
                  passwordForm.reset();
                  setEditPassword(false);
                }}
                disabled={passwordForm.formState.isSubmitting}
              >
                {t("common.cancel")}
              </AppButton>
              <AppButton type="submit" loading={passwordForm.formState.isSubmitting} disabled={!passwordForm.formState.isDirty}>
                {hasPassword ? t("profile.form.changePassword") : t("auth.setPassword")}
              </AppButton>
            </div>
          </form>
        ) : (
          <dl>
            <Row label={t("profile.form.password")} value={hasPassword ? <span className="tracking-widest">••••••••</span> : null} />
            {currentUser?.googleLinked && (
              <Row
                label={t("profile.form.google")}
                value={
                  <span data-testid="google-connected" className="text-sm font-medium text-success">
                    {t("auth.googleConnected")}
                  </span>
                }
              />
            )}
          </dl>
        )}
      </Card>
    </div>
  );
}
