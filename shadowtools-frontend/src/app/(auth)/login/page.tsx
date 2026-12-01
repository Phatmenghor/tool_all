/* English-only login page. */
"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { AppButton, AppLink, AuthCard, PasswordField, TextField } from "@/components/custom";
import { ROUTES } from "@/constants";
import { showToast } from "@/components/shared/common/show-toast";
import { useAuthState } from "@/redux/features/auth/store/state/auth-state";
import { loginService } from "@/redux/features/auth/store/thunks/auth-thunks";
import { LoginFormData, loginSchema } from "@/redux/features/auth/store/models/schema/auth-schema";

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

  async function onSubmit(values: LoginFormData) {
    try {
      const result = await dispatch(loginService(values)).unwrap();
      showToast.success(`Welcome back, ${result.user.displayName}!`);
      const next = searchParams.get("next");
      const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : null;
      const isStaff = result.user.role === "ADMIN" || result.user.role === "EDITOR";
      router.replace(safeNext ?? (isStaff ? ROUTES.DASHBOARD.INDEX : ROUTES.PUBLIC.HOME));
    } catch (error) {
      showToast.error((error as string) || "Something went wrong. Please try again.");
    }
  }

  return (
    <AuthCard
      title="Welcome back"
      description="Sign in to access your history, saved tools, and dashboard."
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
    </AuthCard>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
