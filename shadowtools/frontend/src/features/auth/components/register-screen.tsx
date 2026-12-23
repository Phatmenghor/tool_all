/* English-only registration page. */
"use client";

import { useState } from "react";
import { useRouter } from "@/hooks/use-router";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { AppButton, AppLink, AuthCard, PasswordField, TextField } from "@/components/custom";
import { ROUTES } from "@/constants";
import { showToast } from "@/components/shared/common/show-toast";
import { useAuthState } from "@/features/auth/store/state/auth-state";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { loginService, registerService } from "@/features/auth/store/thunks/auth-thunks";
import { RegisterFormData, registerSchema } from "@/features/auth/store/models/schema/auth-schema";
import { getErrorMessage } from "@/lib/errors";

/** The register screen (rendered by its route). */
export function RegisterScreen() {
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
      showToast.success("Account created. Welcome!");
      router.replace(ROUTES.PUBLIC.HOME);
    } catch (error) {
      showToast.error(getErrorMessage(error, "Something went wrong. Please try again."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthCard
      title="Create an account"
      description="Start using ShadowTools with saved history and higher limits."
      footer={
        <p className="text-muted-foreground">
          Already have an account?{" "}
          <AppLink href={ROUTES.AUTH.LOGIN} variant="primary">
            Sign in
          </AppLink>
        </p>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <TextField
          name="fullName"
          label="Display name"
          placeholder="Enter your display name"
          autoComplete="name"
          control={control}
          error={errors.fullName}
          required
        />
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
        <PasswordField
          name="confirmPassword"
          label="Confirm password"
          placeholder="Confirm your password"
          control={control}
          error={errors.confirmPassword}
          showPassword={showPassword}
          onTogglePassword={() => setShowPassword((v) => !v)}
          required
        />
        <AppButton type="submit" className="w-full" loading={submitting}>
          Create account
        </AppButton>
      </form>
      <GoogleSignInButton
        onSuccess={() => {
          showToast.success("Welcome!");
          router.replace(ROUTES.PUBLIC.HOME);
        }}
      />
    </AuthCard>
  );
}
