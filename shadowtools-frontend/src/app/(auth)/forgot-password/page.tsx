import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ROUTES } from "@/constants/app-routes/routes";

export const metadata: Metadata = { title: "Forgot password", robots: { index: false } };

/** Honest placeholder: password recovery by email needs an email provider, which is not configured. Nothing here pretends to send mail. */
export default function ForgotPasswordPage() {
  return (
    <Card className="w-full max-w-md">
      <CardHeader><h1 className="text-2xl font-bold">Forgot your password?</h1></CardHeader>
      <CardContent className="space-y-4 text-sm text-muted-foreground">
        <p>Automatic password reset by email is not enabled on this service yet, because no email provider has been configured.</p>
        <p>If you are signed in, you can change your password under <Link href={ROUTES.ACCOUNT.SETTINGS} className="text-primary underline">Account → Settings</Link>. Otherwise, <Link href={ROUTES.PUBLIC.CONTACT} className="text-primary underline">contact us</Link> and an administrator can reset it for you.</p>
        <Link href={ROUTES.AUTH.LOGIN} className="text-primary underline">Back to sign in</Link>
      </CardContent>
    </Card>
  );
}
