/* Register screen: sign-up form, then signs the new user in. */
"use client";

import { Heart, History, Sparkles } from "lucide-react";
import { useState } from "react";
import { useRouter } from "@/hooks/use-router";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useOptionalI18n } from "@/context/i18n-provider";
import { AppButton, AppLink, AuthCard, PasswordField, TextField } from "@/components/custom";
import { ROUTES } from "@/constants";
import { showToast } from "@/components/shared/common/show-toast";
import { useAuthState } from "@/features/auth/store/state/auth-state";
import { authToast } from "@/components/auth/auth-toast";
import { AuthProviders } from "@/components/auth/auth-providers";
import { AUTH_BUTTON, AUTH_FORM } from "@/components/auth/auth-styles";
import { FORM_GRID } from "@/components/shared/form-field/form-grid";
import { loginService, registerService } from "@/features/auth/store/thunks/auth-thunks";
import { RegisterFormData, registerSchema } from "@/features/auth/store/models/schema/auth-schema";
import { getErrorMessage } from "@/lib/errors";

/** The register screen (rendered by its route). */
export function RegisterScreen() {
  const { t } = useOptionalI18n();
  const router = useRouter();
  const { dispatch } = useAuthState();
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: { email: "", fullName: "", password: "", confirmPassword: "" },
  });

  async function onSubmit(values: RegisterFormData) {
    setSubmitting(true);
    try {
      await dispatch(registerService({ email: values.email, fullName: values.fullName, password: values.password })).unwrap();
      await dispatch(loginService({ email: values.email, password: values.password })).unwrap();
      showToast.success(t("auth.register.created"), authToast("created"));
      router.replace(ROUTES.PUBLIC.HOME);
    } catch (error) {
      showToast.error(getErrorMessage(error, t("auth.common.error")));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthCard
      title={t("auth.register.title")}
      wide
      hero={{
        line1: t("auth.register.heroLine1"),
        line2: t("auth.register.heroLine2"),
        text: t("auth.register.heroText"),
        features: [
          { icon: Heart, label: t("auth.register.feature1") },
          { icon: History, label: t("auth.register.feature2") },
          { icon: Sparkles, label: t("auth.register.feature3") },
        ],
      }}
      footer={
        <p className="text-muted-foreground">
          {t("auth.register.haveAccount")}{" "}
          <AppLink href={ROUTES.AUTH.LOGIN} variant="primary" className="underline">
            {t("auth.common.signIn")}
          </AppLink>
        </p>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className={AUTH_FORM} noValidate>
        <div className={FORM_GRID}>
          <TextField
            name="fullName"
            label={t("auth.register.displayName")}
            placeholder={t("auth.register.displayNamePh")}
            autoComplete="name"
            control={control}
            error={errors.fullName}
            required
            hideRequiredMark
          />
          <TextField
            name="email"
            label={t("auth.common.email")}
            type="email"
            placeholder={t("auth.common.emailPh")}
            autoComplete="email"
            control={control}
            error={errors.email}
            required
            hideRequiredMark
          />
          <PasswordField
            name="password"
            label={t("auth.common.password")}
            placeholder={t("auth.common.passwordPh")}
            hint={t("auth.common.passwordHint")}
            control={control}
            error={errors.password}
            showPassword={showPassword}
            onTogglePassword={() => setShowPassword((v) => !v)}
            required
            hideRequiredMark
          />
          <PasswordField
            name="confirmPassword"
            label={t("auth.register.confirm")}
            placeholder={t("auth.register.confirmPh")}
            control={control}
            error={errors.confirmPassword}
            showPassword={showPassword}
            onTogglePassword={() => setShowPassword((v) => !v)}
            required
            hideRequiredMark
          />
        </div>
        <AppButton type="submit" className={AUTH_BUTTON} size="lg" loading={submitting}>
          {t("auth.common.createAccount")}
        </AppButton>
      </form>
      <AuthProviders
        onGoogleSuccess={() => {
          showToast.success(t("auth.signedIn"), authToast("signed-in"));
          router.replace(ROUTES.PUBLIC.HOME);
        }}
      />
    </AuthCard>
  );
}
