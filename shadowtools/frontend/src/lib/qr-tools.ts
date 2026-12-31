/* The 22 QR & Barcode Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The category itself lives in the backend (category/qr-barcode-tools.json); this file only classifies slugs. */

export type QrGroup = "qr" | "barcode" | "scan" | "sheet";

export const QR_GROUPS: Record<QrGroup, readonly string[]> = {
  /* QR code generators: Wi-Fi, contact, email, SMS, phone, location, event, WhatsApp, styled and bulk */
  qr: [
    "wifi-qr-generator",
    "vcard-qr-generator",
    "email-qr-generator",
    "sms-qr-generator",
    "phone-qr-generator",
    "geo-location-qr-generator",
    "calendar-event-qr-generator",
    "whatsapp-qr-generator",
    "styled-qr-code-generator",
    "bulk-qr-code-generator",
  ],
  /* 1D barcode generators */
  barcode: [
    "barcode-generator",
    "ean13-barcode-generator",
    "upca-barcode-generator",
    "code128-barcode-generator",
    "isbn-barcode-generator",
    "bulk-barcode-generator",
  ],
  /* Reading codes and checking digits */
  scan: ["qr-code-scanner", "barcode-scanner", "qr-from-pdf-scanner", "barcode-check-digit-validator"],
  /* Printable PDF label sheets */
  sheet: ["qr-label-sheet-generator", "barcode-label-sheet-generator"],
};

const GROUP_BY_SLUG = new Map<string, QrGroup>(
  (Object.entries(QR_GROUPS) as [QrGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export const QR_TOOL_SLUGS: ReadonlySet<string> = new Set(GROUP_BY_SLUG.keys());

export function qrGroupOf(slug: string): QrGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}

/** "wifi-qr-generator" -> "wifiQrGenerator": the key stem used for per-tool extra guide copy (guide.qr.x.<stem>). */
export function qrExtraKey(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}
