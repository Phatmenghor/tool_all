import type { Metadata } from "next";
import { StaticPage } from "@/components/site/static-page";

export const metadata: Metadata = { title: "Cookie Policy", description: "Which cookies ShadowTools sets and why.", alternates: { canonical: "/cookies" } };

export default function Page() {
  return (
    <StaticPage title="Cookie Policy" updated="2026-11-30">
      <p>ShadowTools sets only cookies the site needs to work:</p>
      <ul>
        <li><strong>st-auth-token</strong> and <strong>st-user-info</strong>: keep you signed in after you log in.</li>
        <li><strong>NEXT_LOCALE</strong>: remembers your language choice.</li>
      </ul>
      <p>We do not set advertising or analytics cookies today. If ad networks or analytics are enabled later, this page will be updated and consent will be requested where the law requires it.</p>
    </StaticPage>
  );
}
