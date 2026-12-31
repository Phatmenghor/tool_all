/* Official references by key (tools list the keys in `refs`). Only long-lived primary sources. */
import type { Pair } from "./spec";

export const LINKS: Record<string, { label: Pair; url: string }> = {
  faker: { label: ["Faker.js documentation", "ឯកសារ Faker.js"], url: "https://fakerjs.dev/guide/" },
  datafaker: { label: ["Datafaker documentation", "ឯកសារ Datafaker"], url: "https://www.datafaker.net/documentation/getting-started/" },
  bogus: { label: ["Bogus for .NET", "Bogus សម្រាប់ .NET"], url: "https://github.com/bchavez/Bogus" },
  random: {
    label: ["MDN: crypto.getRandomValues", "MDN: crypto.getRandomValues"],
    url: "https://developer.mozilla.org/docs/Web/API/Crypto/getRandomValues",
  },
  regex: {
    label: ["MDN: Regular expressions", "MDN: កន្សោមទៀងទាត់"],
    url: "https://developer.mozilla.org/docs/Web/JavaScript/Guide/Regular_expressions",
  },
  rfc2606: {
    label: ["RFC 2606: Reserved top-level DNS names", "RFC 2606: ឈ្មោះ DNS កម្រិតកំពូលដែលបានបម្រុង"],
    url: "https://www.rfc-editor.org/rfc/rfc2606",
  },
  rfc5737: {
    label: ["RFC 5737: IPv4 documentation addresses", "RFC 5737: អាសយដ្ឋាន IPv4 សម្រាប់ឯកសារ"],
    url: "https://www.rfc-editor.org/rfc/rfc5737",
  },
  rfc3849: {
    label: ["RFC 3849: IPv6 documentation prefix", "RFC 3849: បុព្វបទ IPv6 សម្រាប់ឯកសារ"],
    url: "https://www.rfc-editor.org/rfc/rfc3849",
  },
  iso3166: { label: ["ISO 3166 country codes", "កូដប្រទេស ISO 3166"], url: "https://www.iso.org/iso-3166-country-codes.html" },
  iso8601: {
    label: ["ISO 8601 date and time", "កាលបរិច្ឆេទ និងពេលវេលា ISO 8601"],
    url: "https://www.iso.org/iso-8601-date-and-time-format.html",
  },
  stripeTest: { label: ["Stripe: test card numbers", "Stripe: លេខកាតសាកល្បង"], url: "https://docs.stripe.com/testing" },
  geojson: { label: ["RFC 7946: GeoJSON", "RFC 7946: GeoJSON"], url: "https://www.rfc-editor.org/rfc/rfc7946" },
  jsonschema: { label: ["JSON Schema", "JSON Schema"], url: "https://json-schema.org/understanding-json-schema/" },
  sqlInsert: { label: ["PostgreSQL: INSERT", "PostgreSQL: INSERT"], url: "https://www.postgresql.org/docs/current/sql-insert.html" },
  flyway: {
    label: ["Flyway migrations", "ការធ្វើចំណាកស្រុក Flyway"],
    url: "https://documentation.red-gate.com/flyway/flyway-concepts/migrations",
  },
  csv: { label: ["RFC 4180: CSV", "RFC 4180: CSV"], url: "https://www.rfc-editor.org/rfc/rfc4180" },
  distributions: {
    label: ["NIST Engineering Statistics Handbook", "សៀវភៅណែនាំស្ថិតិវិស្វកម្ម NIST"],
    url: "https://www.itl.nist.gov/div898/handbook/eda/section3/eda366.htm",
  },
  png: { label: ["PNG specification", "ការបញ្ជាក់ PNG"], url: "https://www.w3.org/TR/png-3/" },
  pdf: {
    label: ["PDF 1.7 reference", "ឯកសារយោង PDF 1.7"],
    url: "https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/PDF32000_2008.pdf",
  },
  wav: { label: ["WAVE file format", "ទម្រង់ឯកសារ WAVE"], url: "https://www.mmsp.ece.mcgill.ca/Documents/AudioFormats/WAVE/WAVE.html" },
  zip: { label: ["ZIP file format", "ទម្រង់ឯកសារ ZIP"], url: "https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT" },
  nist: {
    label: ["NIST: De-identification of personal information", "NIST: ការលុបអត្តសញ្ញាណព័ត៌មានផ្ទាល់ខ្លួន"],
    url: "https://nvlpubs.nist.gov/nistpubs/ir/2015/NIST.IR.8053.pdf",
  },
  owasp: { label: ["OWASP Testing Guide", "មគ្គុទ្ទេសក៍សាកល្បង OWASP"], url: "https://owasp.org/www-project-web-security-testing-guide/" },
  unicode: { label: ["Unicode Standard", "ស្តង់ដារ Unicode"], url: "https://www.unicode.org/standard/standard.html" },
  http: { label: ["RFC 9110: HTTP semantics", "RFC 9110: HTTP semantics"], url: "https://www.rfc-editor.org/rfc/rfc9110" },
};
