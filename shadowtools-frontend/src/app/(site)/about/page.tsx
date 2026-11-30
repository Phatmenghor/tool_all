import type { Metadata } from "next";
import { StaticPage } from "@/components/site/static-page";

export const metadata: Metadata = { title: "About ShadowTools", description: "What ShadowTools is, what it offers today and what is coming next.", alternates: { canonical: "/about" } };

export default function Page() {
  return (
    <StaticPage title="About ShadowTools">
      <p>ShadowTools is an online tools platform. Today it offers a complete set of PDF tools: merge, split, compress, rotate, protect, unlock, watermark, number pages, edit, sign, extract, delete or rearrange pages, convert to and from images, Word, Excel and PowerPoint, and inspect or compare documents.</p>
      <h2>Where we are going</h2>
      <p>The platform is designed for fifteen categories and roughly three hundred tools. We release one category at a time and only list a tool as available when it really works, so you will see some tools marked as coming soon.</p>
      <h2>How we handle your files</h2>
      <p>Uploads are validated, processed in isolation and deleted automatically shortly after your result is ready. Read the <a href="/privacy">Privacy Policy</a> for details.</p>
    </StaticPage>
  );
}
