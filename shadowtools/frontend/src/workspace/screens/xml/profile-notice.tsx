"use client";

/* Keeps bounded XML profile disclosures and upfront operational honesty notices beside the input. */
import { Info } from "lucide-react";
import { AppAlert, AppButton, AppPopover, AppPopoverContent, AppPopoverTrigger } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { XML_PROFILE_DOCS } from "@/tools/docs/xml/profiles";
import type { LayoutProps } from "../../lib/types";

/** Popover trigger showing supported and excluded constructs for bounded XML profile tools. */
export function XmlProfileButton({ slug }: { slug: string }) {
  const { t, locale } = useOptionalI18n();
  const profile = XML_PROFILE_DOCS[slug];
  if (!profile) return null;

  return (
    <AppPopover>
      <AppPopoverTrigger asChild>
        <AppButton
          type="button"
          variant="outline"
          size="sm"
          className="h-auto min-h-[var(--control-sm)] max-w-full whitespace-normal break-words text-xs font-medium"
          data-testid="xml-profile-trigger"
        >
          {t("xmlTools.profile.title")}
        </AppButton>
      </AppPopoverTrigger>
      <AppPopoverContent align="start" className="max-h-[60dvh] w-[min(28rem,90vw)] space-y-3 overflow-auto text-sm">
        <div>
          <h3 className="font-medium">{t("xmlTools.profile.supports")}</h3>
          <p className="mt-1 text-muted-foreground">{locale === "kh" ? profile.supported.kh : profile.supported.en}</p>
        </div>
        <div>
          <h3 className="font-medium">{t("xmlTools.profile.excludes")}</h3>
          <p className="mt-1 text-muted-foreground">{locale === "kh" ? profile.unsupported.kh : profile.unsupported.en}</p>
        </div>
      </AppPopoverContent>
    </AppPopover>
  );
}

/** Semantic info banner for tools whose workflow relies on local/demo constraints (SOAP CORS, public demo AES keys, ephemeral test signing keys). */
export function XmlInfoNotice({ slug }: { slug: string }) {
  const { t, locale } = useOptionalI18n();
  const kh = locale === "kh";

  let text: string | null = null;
  if (slug === "soap-api-tester") {
    text = t("xmlTools.soapCors");
  } else if (slug === "xml-encryption" || slug === "xml-decryption") {
    text = kh
      ? "សោក្នុងឧទាហរណ៍គឺជាសោសាធារណៈសម្រាប់សាកល្បង។ សម្រាប់ទិន្នន័យពិត សូមបង្កើតសោ AES-256 ចៃដន្យ ៦៤ តួអក្សរគោលដប់ប្រាំមួយ ហើយចែកចាយដោយឡែក។"
      : "Example keys are public demo keys. For real data, generate a random 64-hex AES-256 key and share it out of band.";
  } else if (slug === "xml-digital-signature-generator") {
    text = kh
      ? "សោតេស្តដែលបង្កើតក្នុងកម្មវិធីរុករកស្ថិតក្នុងអង្គចងចាំបណ្ដោះអាសន្នតែប៉ុណ្ណោះ។ សម្រាប់ឯកសារពិត សូមប្រើសោចុះហត្ថលេខា PKCS#8 ផ្ទាល់ខ្លួន។"
      : "Browser-generated test keys stay in memory for local testing only. Use your own PKCS#8 signing key for real documents.";
  }

  if (!text) return null;

  return (
    <div className="shrink-0 border-b border-border/60 px-3 py-2">
      <AppAlert
        role="note"
        data-testid="xml-info-notice"
        className="items-start border-info/30 bg-info-50 px-3 py-2 text-xs font-normal leading-relaxed text-foreground [&>svg]:text-info"
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0 break-words">{text}</span>
      </AppAlert>
    </div>
  );
}

/** Standalone profile notice panel kept for direct panel registration. */
export function xmlProfileNotice({ detail }: LayoutProps) {
  if (!XML_PROFILE_DOCS[detail.tool.slug]) return null;
  return (
    <div className="shrink-0 border-b border-border/60 px-3 py-2">
      <XmlProfileButton slug={detail.tool.slug} />
    </div>
  );
}
