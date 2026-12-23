/** Page for the privacy route. */
import type { Metadata } from "next";
import { StaticPage } from "@/components/site/static-page";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How ShadowTools handles uploaded files, accounts, cookies and usage data.",
  alternates: { canonical: "/privacy" },
};

export default function Page() {
  return (
    <StaticPage title="Privacy Policy" updated="2026-11-30">
      <p>
        This policy describes what the service actually does today. It is a plain-language summary and should be reviewed by legal counsel
        before commercial launch.
      </p>
      <h2>Files you upload</h2>
      <ul>
        <li>Files are sent over an encrypted connection, checked, and processed by our own servers.</li>
        <li>Results are stored in private storage and are only downloadable with a one-time secret link shown to you.</li>
        <li>
          Results are deleted automatically after a short retention period (30 minutes by default). Original uploads are not kept after
          processing.
        </li>
        <li>We never read your documents and never send them to third-party AI providers.</li>
        <li>Passwords you enter for protecting or unlocking a PDF are used only for that operation and are not stored or logged.</li>
      </ul>
      <h2>Account and usage data</h2>
      <ul>
        <li>If you register we store your email, display name and a salted password hash.</li>
        <li>
          For daily limits we record how many files you processed per day. Visitors without an account are counted using a salted hash of
          their IP address; the raw address is not stored with the count.
        </li>
        <li>Processing history keeps metadata only (tool, size, time, status), never file contents.</li>
      </ul>
      <h2>Your choices</h2>
      <p>You can delete your processing history on request. Ask the site administrator.</p>
    </StaticPage>
  );
}
