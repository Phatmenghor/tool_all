"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Wrench, Loader2 } from "lucide-react";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ROUTES } from "@/constants/app-routes/routes";
import { showToast } from "@/components/shared/common/show-toast";
import { useAuthState } from "@/redux/features/auth/store/state/auth-state";
import { loginService, registerService } from "@/redux/features/auth/store/thunks/auth-thunks";
import { RegisterFormData, registerSchema } from "@/redux/features/auth/store/models/schema/auth-schema";

export default function RegisterPage() {
  const router = useRouter();
  const { dispatch } = useAuthState();
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: { email: "", displayName: "", password: "", confirmPassword: "" },
  });

  async function onSubmit(values: RegisterFormData) {
    setSubmitting(true);
    try {
      await dispatch(registerService({ email: values.email, displayName: values.displayName, password: values.password })).unwrap();
      await dispatch(loginService({ email: values.email, password: values.password })).unwrap();
      showToast.success("Account created. Welcome!");
      router.replace(ROUTES.PUBLIC.HOME);
    } catch (error) {
      showToast.error((error as string) || "Registration failed");
    } finally {
      setSubmitting(false);
    }
  }

  const field = (name: keyof RegisterFormData, label: string, type = "text", autoComplete = "off") => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input {...field} type={type} autoComplete={autoComplete} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );

  return (
    <Card className="w-full max-w-md border-border/60 shadow-2xl">
      <CardHeader className="space-y-3 text-center">
        <Link href="/" className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-primary">
          <Wrench className="h-6 w-6 text-primary-foreground" />
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">Create your account</h1>
        <p className="text-sm text-muted-foreground">Keep your history and saved tools, with higher daily limits.</p>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            {field("displayName", "Name", "text", "name")}
            {field("email", "Email", "email", "email")}
            {field("password", "Password", "password", "new-password")}
            {field("confirmPassword", "Confirm password", "password", "new-password")}
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Create account
            </Button>
          </form>
        </Form>
        <p className="mt-6 text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link href={ROUTES.AUTH.LOGIN} className="font-medium text-primary hover:underline">
            Sign in
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
