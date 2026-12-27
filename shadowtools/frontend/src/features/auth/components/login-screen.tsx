/* Login screen: email + password form and Google sign-in. */
"use client";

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
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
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
    showToast.success(t("auth.login.welcome", { name: user.fullName }));
    const next = searchParams.get("next");
    const safe = next && next.startsWith("/") && !next.startsWith("//") ? next : null;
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
      description={t("auth.login.description")}
      footer={
        <>
          <p>
            <AppLink href={ROUTES.AUTH.FORGOT} variant="primary" className="underline">
              {t("auth.login.forgot")}
            </AppLink>
          </p>
          <p className="text-muted-foreground">
            {t("auth.login.noAccount")}{" "}
            <AppLink href={ROUTES.AUTH.REGISTER} variant="primary" className="underline">
              {t("auth.common.createAccount")}
            </AppLink>
          </p>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <TextField
          name="email"
          label={t("auth.common.email")}
          type="email"
          placeholder={t("auth.common.emailPh")}
          autoComplete="email"
          control={control}
          error={errors.email}
          required
        />
        <PasswordField
          name="password"
          label={t("auth.common.password")}
          placeholder={t("auth.common.passwordPh")}
          control={control}
          error={errors.password}
          showPassword={showPassword}
          onTogglePassword={() => setShowPassword((v) => !v)}
          required
        />
        <AppButton type="submit" className="w-full" size="lg" loading={isLoading}>
          {t("auth.common.signIn")}
        </AppButton>
      </form>
      <GoogleSignInButton onSuccess={(r) => finishLogin(r.user)} />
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
