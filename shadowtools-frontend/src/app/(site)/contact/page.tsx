import type { Metadata } from "next";
import { StaticPage } from "@/components/site/static-page";

export const metadata: Metadata = { title: "Contact", description: "How to reach the ShadowTools team.", alternates: { canonical: "/contact" } };

export default function Page() {
  // The address is configuration, not code: nothing is invented when it is not set.
  const email = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  return (
    <StaticPage title="Contact us">
      {email ? (
        <>
          <p>Questions, feedback, plan upgrades or bug reports: email <a href={`mailto:${email}`}>{email}</a>.</p>
          <p>Please do not attach sensitive documents to emails.</p>
        </>
      ) : (
        <p className="rounded-lg border border-dashed p-4 text-muted-foreground">The contact address has not been configured for this deployment yet (set NEXT_PUBLIC_CONTACT_EMAIL).</p>
      )}
    </StaticPage>
  );
}
