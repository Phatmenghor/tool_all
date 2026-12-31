/* Login screen: email + password form and Google sign-in. */
"use client";

import { Heart, History, Zap } from "lucide-react";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useRouter } from "@/hooks/use-router";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useOptionalI18n } from "@/context/i18n-provider";
import { AppButton, AppLink, AuthCard, PasswordField, TextField } from "@/components/custom";
import { canAccessAdmin } from "@/lib/access";
import { ROUTES } from "@/constants";
import { showToast } from "@/components/shared/common/show-toast";
import { useAuthState } from "@/features/auth/store/state/auth-state";
import { authToast } from "@/components/auth/auth-toast";
import { AuthProviders } from "@/components/auth/auth-providers";
import { AUTH_BUTTON, AUTH_FORM } from "@/components/auth/auth-styles";
import type { UserResponseModel } from "@/features/auth/store/models/response/auth-response";
import { loginService } from "@/features/auth/store/thunks/auth-thunks";
import { LoginFormData, loginSchema } from "@/features/auth/store/models/schema/auth-schema";
import { getErrorMessage } from "@/lib/errors";

function LoginForm() {
  const { t } = useOptionalI18n();
  const [showPassword, setShowPassword] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isLoading, dispatch } = useAuthState();

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  /** Shared by email sign-in and "Continue with Google". */
  function finishLogin(user: UserResponseModel) {
    showToast.success(t("auth.signedIn"), authToast("signed-in"));
    const next = searchParams.get("next");
    // "/\\host" and control characters are read by browsers like "//host", which would leave the site
    const safe = next && next.startsWith("/") && !next.startsWith("//") && !/[\\\u0000-\u001f]/.test(next) ? next : null;
    // one sign-in for everyone: staff are pushed to the admin console, customers to the public site
    if (canAccessAdmin(user)) router.replace(safe?.startsWith("/admin") ? safe : ROUTES.DASHBOARD.INDEX);
    else router.replace(safe && !safe.startsWith("/admin") ? safe : ROUTES.PUBLIC.HOME);
  }

  async function onSubmit(values: LoginFormData) {
    try {
      const result = await dispatch(loginService(values)).unwrap();
      finishLogin(result.user);
    } catch (error) {
      showToast.error(getErrorMessage(error, t("auth.common.error")));
    }
  }

  return (
    <AuthCard
      title={t("auth.login.title")}
      hero={{
        line1: t("auth.login.heroLine1"),
        line2: t("auth.login.heroLine2"),
        text: t("auth.login.heroText"),
        features: [
          { icon: Heart, label: t("auth.login.feature1") },
          { icon: History, label: t("auth.login.feature2") },
          { icon: Zap, label: t("auth.login.feature3") },
        ],
      }}
      footer={
        <p className="text-muted-foreground">
          {t("auth.login.noAccount")}{" "}
          <AppLink href={ROUTES.AUTH.REGISTER} variant="primary" className="underline">
            {t("auth.common.signUp")}
          </AppLink>
        </p>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className={AUTH_FORM} noValidate>
        <TextField
          name="email"
          label={t("auth.common.email")}
          type="email"
          placeholder={t("auth.common.emailPh")}
          autoComplete="username"
          control={control}
          error={errors.email}
          required
          hideRequiredMark
        />
        <PasswordField
          name="password"
          label={t("auth.common.password")}
          labelAction={
            <AppLink href={ROUTES.AUTH.FORGOT} variant="primary" className="text-sm">
              {t("auth.login.forgot")}
            </AppLink>
          }
          placeholder={t("auth.common.passwordPh")}
          autoComplete="current-password"
          control={control}
          error={errors.password}
          showPassword={showPassword}
          onTogglePassword={() => setShowPassword((v) => !v)}
          required
          hideRequiredMark
        />
        <AppButton type="submit" className={AUTH_BUTTON} size="lg" loading={isLoading}>
          {t("auth.common.signIn")}
        </AppButton>
      </form>
      <AuthProviders onGoogleSuccess={(r) => finishLogin(r.user)} />
    </AuthCard>
  );
}

/** The login screen (rendered by its route). */
export function LoginScreen() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
