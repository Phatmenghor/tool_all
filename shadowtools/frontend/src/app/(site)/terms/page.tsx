/** Page for the terms route. */
import type { Metadata } from "next";
import { StaticPage } from "@/components/site/static-page";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "The rules for using ShadowTools.",
  alternates: { canonical: "/terms" },
};

export default function Page() {
  return (
    <StaticPage title="Terms of Service" updated="2026-11-30">
      <p>These terms are a plain-language starting point and should be reviewed by legal counsel before commercial launch.</p>
      <h2>Using the service</h2>
      <ul>
        <li>Only upload files you own or are allowed to process.</li>
        <li>
          The Unlock PDF tool removes a password you already know. It is not a password-cracking tool and you must be authorised to open the
          file.
        </li>
        <li>Do not use the service to break the law, attack the service, or bypass its limits.</li>
      </ul>
      <h2>Limits and availability</h2>
      <p>
        The service is free and has file-size and page limits. We may change limits and may suspend accounts that abuse the service. The
        service is provided as is; conversions between formats cannot always be perfect and each tool page lists its known limitations.
      </p>
      <h2>Paid plans</h2>
      <p>Online payments are not enabled yet. Any paid access is arranged directly with us.</p>
    </StaticPage>
  );
}
