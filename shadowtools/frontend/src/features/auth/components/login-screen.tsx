/* English-only login page. */
"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useRouter } from "@/hooks/use-router";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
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
    showToast.success(`Welcome back, ${user.fullName}!`);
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
      showToast.error(getErrorMessage(error, "Something went wrong. Please try again."));
    }
  }

  return (
    <AuthCard
      title="Welcome back"
      description="Sign in to access your history and saved tools."
      footer={
        <>
          <p>
            <AppLink href={ROUTES.AUTH.FORGOT} variant="muted" className="underline">
              Forgot password?
            </AppLink>
          </p>
          <p className="text-muted-foreground">
            Don&apos;t have an account?{" "}
            <AppLink href={ROUTES.AUTH.REGISTER} variant="primary">
              Create account
            </AppLink>
          </p>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <TextField
          name="email"
          label="Email"
          type="email"
          placeholder="Enter your email"
          autoComplete="email"
          control={control}
          error={errors.email}
          required
        />
        <PasswordField
          name="password"
          label="Password"
          placeholder="Enter your password"
          control={control}
          error={errors.password}
          showPassword={showPassword}
          onTogglePassword={() => setShowPassword((v) => !v)}
          required
        />
        <AppButton type="submit" className="w-full" loading={isLoading}>
          Sign in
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
