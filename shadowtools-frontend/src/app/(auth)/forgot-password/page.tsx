import type { Metadata } from "next";
import { AppLink, AuthCard } from "@/components/custom";
import { ROUTES } from "@/constants";

export const metadata: Metadata = { title: "Forgot password", robots: { index: false } };

/** Honest placeholder: password recovery by email needs an email provider, which is not configured. Nothing here pretends to send mail. */
export default function ForgotPasswordPage() {
  return (
    <AuthCard
      title="Forgot your password?"
      footer={
        <AppLink href={ROUTES.AUTH.LOGIN} variant="primary">
          Back to sign in
        </AppLink>
      }
    >
      <div className="space-y-3 text-sm leading-relaxed text-muted-foreground">
        <p>Automatic password reset by email is not enabled on this service yet, because no email provider has been configured.</p>
        <p>
          If you are signed in, you can change your password under{" "}
          <AppLink href={ROUTES.ACCOUNT.SETTINGS} variant="primary" className="underline">
            Account → Settings
          </AppLink>
          . Otherwise,{" "}
          <AppLink href={ROUTES.PUBLIC.CONTACT} variant="primary" className="underline">
            contact us
          </AppLink>{" "}
          and an administrator can reset it for you.
        </p>
      </div>
    </AuthCard>
  );
}
