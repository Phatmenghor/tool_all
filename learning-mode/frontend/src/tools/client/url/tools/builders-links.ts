/* URL Tools: builders module, part 2 (app, file, mail, phone, messaging, map, calendar and QR links). */
import qrcode from "qrcode-generator";
import { buildUri } from "../core/build";
import { fail } from "../core/errors";
import { bo, kvLines, limit, listOpt, mk, nu, se, ta, tx, type Opts, type UrlTool } from "../core/kit";
import { encodeComponent, pctEncode, UNRESERVED } from "../core/rfc3986";
import { out } from "../core/spec";
import { readLines, serializeQuery } from "../core/url-common";

const U = new Set(Array.from(UNRESERVED, (c) => c.charCodeAt(0)));
const enc = (s: string): string => pctEncode(s, U);
const str = (o: Opts, name: string, def = ""): string => (o.str(name, def, false, null, 100_000) ?? def).trim();
const DANGEROUS = new Set(["javascript", "data", "vbscript", "file", "about", "blob", "chrome", "view-source"]);
const RESERVED_SCHEMES = new Set(["http", "https", "ftp", "ftps", "mailto", "tel", "sms", "ws", "wss", "ssh", "urn", "geo", "magnet"]);

function schemeOf(o: Opts, name = "scheme"): string {
  const s = str(o, name).toLowerCase().replace(/:\/*$/, "");
  if (!/^[a-z][a-z0-9+.-]*$/.test(s)) fail("badScheme", { scheme: s });
  if (DANGEROUS.has(s)) fail("dangerousScheme", { scheme: s });
  return s;
}

const pairsOf = (o: Opts, name: string): { key: string; value: string; hasEquals: boolean }[] =>
  kvLines(o.str(name, "", false, null, 100_000) ?? "").map(([key, value]) => ({ key, value, hasEquals: true }));

const EMAIL = /^[^\s@<>(),;:\\"[\]]+@[^\s@<>(),;:\\"[\]]+\.[^\s@<>(),;:\\"[\]]+$/;

/** E.164-style number: keeps digits and a leading plus. */
const digits = (s: string): string => s.replace(/\D/g, "");

// ------------------------------------------------------------------------------------------------- calendar
const pad = (n: number, w = 2): string => String(n).padStart(w, "0");
interface Moment {
  utc?: Date;
  local?: string;
}
function moment(s: string, name: string): Moment {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?(Z|[+-]\d{2}:?\d{2})?$/.exec(s.trim());
  if (!m) return fail("badDate", { value: `${name}: ${s}` });
  const [, y, mo, d, h = "00", mi = "00", se_ = "00", z] = m;
  if (Number(mo) < 1 || Number(mo) > 12 || Number(d) < 1 || Number(d) > 31 || Number(h) > 23 || Number(mi) > 59 || Number(se_) > 59)
    return fail("badDate", { value: `${name}: ${s}` });
  if (z) {
    const t = new Date(`${y}-${mo}-${d}T${h}:${mi}:${se_}${z === "Z" ? "Z" : z.length === 5 ? `${z.slice(0, 3)}:${z.slice(3)}` : z}`);
    if (Number.isNaN(t.getTime())) return fail("badDate", { value: `${name}: ${s}` });
    return { utc: t };
  }
  return { local: `${y}${mo}${d}T${h}${mi}${se_}` };
}
const utcStamp = (d: Date): string =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
const stamp = (m: Moment): string => (m.utc ? utcStamp(m.utc) : (m.local as string));
const icsEscape = (s: string): string => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
function fold(line: string): string {
  const bytes = new TextEncoder();
  let out_ = "";
  let cur = "";
  let len = 0;
  for (const ch of line) {
    const l = bytes.encode(ch).length;
    if (len + l > 74) {
      out_ += `${cur}\r\n `;
      cur = "";
      len = 1;
    }
    cur += ch;
    len += l;
  }
  return out_ + cur;
}

// ------------------------------------------------------------------------------------------------- QR
export function qrSvg(text: string, ec: "L" | "M" | "Q" | "H", scale: number, border: number, dark: string, light: string): string {
  const bytes = new TextEncoder().encode(text);
  if (bytes.length > 2000) fail("qrTooLong", { max: 2000 });
  qrcode.stringToBytes = (s: string) => Array.from(new TextEncoder().encode(s));
  const qr = qrcode(0, ec);
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const side = (n + 2 * border) * scale;
  let path = "";
  for (let y = 0; y < n; y += 1) {
    let x = 0;
    while (x < n) {
      if (qr.isDark(y, x)) {
        const start = x;
        while (x < n && qr.isDark(y, x)) x += 1;
        path += `M${(border + start) * scale} ${(border + y) * scale}h${(x - start) * scale}v${scale}h-${(x - start) * scale}z`;
      } else x += 1;
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}" viewBox="0 0 ${side} ${side}"><rect width="100%" height="100%" fill="${light}"/><path d="${path}" fill="${dark}"/></svg>`;
}
const COLOR = /^#[0-9a-fA-F]{6}$/;

export const linkTools: Record<string, UrlTool> = {
  "deep-link-generator": mk({
    kh: "កម្មវិធីបង្កើត Deep Link",
    ov: [
      "Builds a mobile deep link in the three shapes apps need: a custom-scheme link (myapp://product/42?ref=ad), an Android intent: URL with a browser fallback, and the plain web fallback address.",
      "បង្កើត deep link ទូរស័ព្ទក្នុងរូបរាងបីដែលកម្មវិធីត្រូវការ៖ តំណ custom-scheme (myapp://product/42?ref=ad) URL intent: របស់ Android ជាមួយ fallback កម្មវិធីរុករក និងអាសយដ្ឋាន fallback គេហទំព័រធម្មតា។",
    ],
    use: [
      "Use it for campaign links, QR codes and emails that should open a screen of your app and fall back to the web page when the app is missing.",
      "ប្រើសម្រាប់តំណយុទ្ធនាការ QR code និងអ៊ីមែលដែលគួរបើកអេក្រង់នៃកម្មវិធីរបស់អ្នក ហើយធ្លាក់ទៅទំព័រគេហទំព័រពេលគ្មានកម្មវិធី។",
    ],
    lim: limit(
      "Custom schemes are not unique: any app can claim the same scheme, so they must never carry secrets and are weaker than verified Universal Links or Android App Links. Support in in-app browsers and email clients varies. The output is not tested on a device.",
      "custom scheme មិនតែមួយគត់ទេ៖ កម្មវិធីណាក៏អាចទាមទារ scheme ដូចគ្នា ដូច្នេះវាមិនត្រូវផ្ទុកអាថ៌កំបាំងទេ ហើយខ្សោយជាង Universal Links ឬ Android App Links ដែលបានផ្ទៀងផ្ទាត់។ ការគាំទ្រក្នុងកម្មវិធីរុករកក្នុងកម្មវិធី និងកម្មវិធីអ៊ីមែលខុសគ្នា។ លទ្ធផលមិនត្រូវបានសាកល្បងលើឧបករណ៍ទេ។",
    ),
    input: false,
    opts: [
      tx("scheme", "myapp", "App URL scheme (letters, digits, + - .).", "scheme URL របស់កម្មវិធី (អក្សរ លេខ + - .)។"),
      tx("host", "product", "Host part of the link (the first level, for example product).", "ផ្នែក host នៃតំណ (កម្រិតដំបូង ឧទាហរណ៍ product)។"),
      tx("path", "/42", "Path after the host.", "path ក្រោយ host។"),
      ta("params", "Query parameters as name=value lines.", "ប៉ារ៉ាម៉ែត្រ query ជាបន្ទាត់ name=value។", "ref=ad"),
      tx(
        "androidPackage",
        "com.example.app",
        "Android package name for the intent URL (empty to skip).",
        "ឈ្មោះកញ្ចប់ Android សម្រាប់ URL intent (ទទេដើម្បីរំលង)។",
      ),
      tx(
        "fallbackUrl",
        "https://example.com/product/42",
        "Web address used when the app is not installed (https only).",
        "អាសយដ្ឋានគេហទំព័រប្រើពេលកម្មវិធីមិនបានដំឡើង (https តែប៉ុណ្ណោះ)។",
      ),
    ],
    s: [
      {
        scheme: "myapp",
        host: "product",
        path: "/42",
        params: "ref=ad",
        androidPackage: "com.example.app",
        fallbackUrl: "https://example.com/product/42",
      },
      { scheme: "shop", host: "cart", path: "", params: "coupon=SAVE 10", androidPackage: "", fallbackUrl: "" },
    ],
    rel: ["universal-link-generator", "android-app-link-generator", "mobile-app-url-scheme-generator"],
    refs: ["apple-universal-links", "android-app-links", "iana-uri-schemes"],
    run: (o) => {
      const scheme = schemeOf(o);
      const link = buildUri({ scheme, host: str(o, "host"), path: str(o, "path"), params: pairsOf(o, "params"), idn: false });
      const fb = str(o, "fallbackUrl");
      if (fb && !/^https:\/\//i.test(fb)) fail("httpsOnly");
      const pkg = str(o, "androidPackage");
      if (pkg && !/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/.test(pkg)) fail("badPackage", { name: pkg });
      const rest = link.slice(scheme.length + 3);
      const intent = pkg
        ? `intent://${rest}#Intent;scheme=${scheme};package=${pkg};${fb ? `S.browser_fallback_url=${enc(fb)};` : ""}end`
        : "";
      return {
        customSchemeLink: link,
        androidIntentUrl: intent,
        webFallback: fb,
        note: "Custom schemes are not verified ownership; prefer Universal Links / App Links for production.",
      };
    },
  }),
  "universal-link-generator": mk({
    kh: "កម្មវិធីបង្កើត Universal Link",
    ov: [
      "Generates the apple-app-site-association file for iOS Universal Links (appIDs and path components), the associated-domains entitlement (applinks:domain), the exact hosting address and an example link.",
      "បង្កើតឯកសារ apple-app-site-association សម្រាប់ iOS Universal Links (appIDs និងសមាសភាគ path) សិទ្ធិ associated-domains (applinks:domain) អាសយដ្ឋានបង្ហោះពិតប្រាកដ និងតំណគំរូ។",
    ],
    use: [
      "Use it when you set up https links that open your iOS app directly, and need the JSON file for your web server.",
      "ប្រើពេលអ្នកដំឡើងតំណ https ដែលបើកកម្មវិធី iOS របស់អ្នកដោយផ្ទាល់ ហើយត្រូវការឯកសារ JSON សម្រាប់ម៉ាស៊ីនបម្រើគេហទំព័រ។",
    ],
    lim: limit(
      "Only the file is generated: Apple verifies it through its own CDN, so a change can take time to apply, the file must be served over HTTPS with no redirect at /.well-known/apple-app-site-association, and the app needs the matching entitlement. Nothing is tested against a device or Apple's validator.",
      "មានតែឯកសារទេដែលត្រូវបានបង្កើត៖ Apple ផ្ទៀងផ្ទាត់វាតាម CDN ផ្ទាល់ខ្លួន ដូច្នេះការផ្លាស់ប្តូរអាចចំណាយពេលមុននឹងអនុវត្ត ឯកសារត្រូវបម្រើតាម HTTPS ដោយគ្មានការបញ្ជូនបន្តត្រង់ /.well-known/apple-app-site-association ហើយកម្មវិធីត្រូវការសិទ្ធិដែលត្រូវគ្នា។ គ្មានអ្វីត្រូវបានសាកល្បងលើឧបករណ៍ ឬកម្មវិធីផ្ទៀងផ្ទាត់របស់ Apple ទេ។",
    ),
    input: false,
    opts: [
      tx("domain", "example.com", "Domain that hosts the file.", "ដែនដែលបង្ហោះឯកសារ។"),
      tx(
        "appId",
        "ABCDE12345.com.example.app",
        "Team ID and bundle ID: TEAMID.bundle.identifier.",
        "Team ID និង bundle ID៖ TEAMID.bundle.identifier។",
      ),
      ta(
        "paths",
        "Path patterns that open the app, one per line (* wildcard). Prefix NOT to exclude.",
        "គំរូ path ដែលបើកកម្មវិធី មួយក្នុងមួយបន្ទាត់ (* ជា wildcard)។ ដាក់ NOT នៅមុខដើម្បីដក។",
        "/products/*\nNOT /products/private/*",
      ),
    ],
    s: [
      { domain: "example.com", appId: "ABCDE12345.com.example.app", paths: "/products/*\nNOT /products/private/*" },
      { domain: "shop.example.org", appId: "TEAM123456.org.example.shop", paths: "/*" },
    ],
    rel: ["android-app-link-generator", "deep-link-generator", "mobile-app-url-scheme-generator"],
    refs: ["apple-universal-links"],
    run: (o) => {
      const domain = str(o, "domain").toLowerCase();
      if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(domain)) fail("badHost", { host: domain });
      const appId = str(o, "appId");
      if (!/^[A-Z0-9]{10}\.[A-Za-z0-9][A-Za-z0-9.-]*$/.test(appId)) fail("badAppId", { value: appId });
      const comps = listOpt(o, "paths").map((p) => (p.startsWith("NOT ") ? { "/": p.slice(4).trim(), exclude: true } : { "/": p }));
      if (comps.some((c) => !c["/"].startsWith("/"))) fail("pathsStartSlash");
      const aasa = { applinks: { details: [{ appIDs: [appId], components: comps }] } };
      return {
        hostAt: `https://${domain}/.well-known/apple-app-site-association`,
        contentType: "application/json (no file extension, no redirect)",
        entitlement: `applinks:${domain}`,
        file: JSON.stringify(aasa, null, 2),
        exampleLink: `https://${domain}${(comps.find((c) => !("exclude" in c))?.["/"] ?? "/").replace(/\*/g, "example")}`,
      };
    },
  }),
  "android-app-link-generator": mk({
    kh: "កម្មវិធីបង្កើត Android App Link",
    ov: [
      "Generates the assetlinks.json file for Android App Links, the verified intent-filter for AndroidManifest.xml, an example link and the adb command that checks the verification.",
      "បង្កើតឯកសារ assetlinks.json សម្រាប់ Android App Links intent-filter ដែលបានផ្ទៀងផ្ទាត់សម្រាប់ AndroidManifest.xml តំណគំរូ និងពាក្យបញ្ជា adb ដែលពិនិត្យការផ្ទៀងផ្ទាត់។",
    ],
    use: [
      "Use it to open https links directly in your Android app without the chooser dialog.",
      "ប្រើដើម្បីបើកតំណ https ដោយផ្ទាល់ក្នុងកម្មវិធី Android របស់អ្នកដោយគ្មានប្រអប់ជ្រើសរើស។",
    ],
    lim: limit(
      "The SHA-256 fingerprint of your signing certificate must be correct (the Play App Signing key when you publish through Google Play); it is checked only for format here. The file must be served over HTTPS at /.well-known/assetlinks.json without redirects. Nothing is verified against a device.",
      "ស្នាមម្រាមដៃ SHA-256 នៃវិញ្ញាបនបត្រចុះហត្ថលេខារបស់អ្នកត្រូវតែត្រឹមត្រូវ (សោ Play App Signing ពេលផ្សព្វផ្សាយតាម Google Play); វាត្រូវបានពិនិត្យតែទម្រង់ប៉ុណ្ណោះនៅទីនេះ។ ឯកសារត្រូវបម្រើតាម HTTPS ត្រង់ /.well-known/assetlinks.json ដោយគ្មានការបញ្ជូនបន្ត។ គ្មានអ្វីត្រូវបានផ្ទៀងផ្ទាត់លើឧបករណ៍ទេ។",
    ),
    input: false,
    opts: [
      tx("domain", "example.com", "Domain that hosts the file.", "ដែនដែលបង្ហោះឯកសារ។"),
      tx("package", "com.example.app", "Android application ID.", "លេខសម្គាល់កម្មវិធី Android។"),
      ta(
        "fingerprints",
        "SHA-256 certificate fingerprints, one per line (AA:BB:... with 32 pairs).",
        "ស្នាមម្រាមដៃវិញ្ញាបនបត្រ SHA-256 មួយក្នុងមួយបន្ទាត់ (AA:BB:... ៣២ គូ)។",
        "14:6D:E9:83:C5:73:06:50:D8:EE:B9:95:2F:34:FC:64:16:A0:83:42:E6:1D:BE:A8:8A:04:96:B2:3F:CF:44:E5",
      ),
      tx(
        "pathPrefix",
        "/products",
        "Path prefix handled by the app (empty for all paths).",
        "បុព្វបទ path ដែលកម្មវិធីគ្រប់គ្រង (ទទេសម្រាប់ path ទាំងអស់)។",
      ),
    ],
    s: [
      {
        domain: "example.com",
        package: "com.example.app",
        fingerprints: "14:6D:E9:83:C5:73:06:50:D8:EE:B9:95:2F:34:FC:64:16:A0:83:42:E6:1D:BE:A8:8A:04:96:B2:3F:CF:44:E5",
        pathPrefix: "/products",
      },
      {
        domain: "shop.example.org",
        package: "org.example.shop",
        fingerprints: "14:6D:E9:83:C5:73:06:50:D8:EE:B9:95:2F:34:FC:64:16:A0:83:42:E6:1D:BE:A8:8A:04:96:B2:3F:CF:44:E5",
        pathPrefix: "",
      },
    ],
    rel: ["universal-link-generator", "deep-link-generator", "mobile-app-url-scheme-generator"],
    refs: ["android-app-links"],
    run: (o) => {
      const domain = str(o, "domain").toLowerCase();
      if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(domain)) fail("badHost", { host: domain });
      const pkg = str(o, "package");
      if (!/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/.test(pkg)) fail("badPackage", { name: pkg });
      const fps = listOpt(o, "fingerprints").map((f) => f.toUpperCase());
      if (fps.length === 0) fail("needFingerprint");
      for (const f of fps) if (!/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(f)) fail("badFingerprint", { value: f.slice(0, 40) });
      const prefix = str(o, "pathPrefix");
      const assetlinks = [
        {
          relation: ["delegate_permission/common.handle_all_urls"],
          target: { namespace: "android_app", package_name: pkg, sha256_cert_fingerprints: fps },
        },
      ];
      const xml = `<intent-filter android:autoVerify="true">\n  <action android:name="android.intent.action.VIEW" />\n  <category android:name="android.intent.category.DEFAULT" />\n  <category android:name="android.intent.category.BROWSABLE" />\n  <data android:scheme="https" android:host="${domain}"${prefix ? ` android:pathPrefix="${prefix.replace(/"/g, "&quot;")}"` : ""} />\n</intent-filter>`;
      return {
        hostAt: `https://${domain}/.well-known/assetlinks.json`,
        assetlinks: JSON.stringify(assetlinks, null, 2),
        intentFilter: xml,
        exampleLink: `https://${domain}${prefix || "/"}`,
        verifyCommand: `adb shell pm get-app-links ${pkg}`,
      };
    },
  }),
  "mobile-app-url-scheme-generator": mk({
    kh: "កម្មវិធីបង្កើត URL scheme កម្មវិធីទូរស័ព្ទ",
    ov: [
      "Builds links for a custom app URL scheme and the snippets that register it: the iOS Info.plist CFBundleURLTypes entry and the Android intent-filter. The scheme name is checked against RFC 3986 and a list of reserved names.",
      "បង្កើតតំណសម្រាប់ URL scheme កម្មវិធីផ្ទាល់ខ្លួន និងកូដដែលចុះបញ្ជីវា៖ ធាតុ CFBundleURLTypes ក្នុង Info.plist របស់ iOS និង intent-filter របស់ Android។ ឈ្មោះ scheme ត្រូវបានពិនិត្យតាម RFC 3986 និងបញ្ជីឈ្មោះដែលបម្រុងទុក។",
    ],
    use: [
      "Use it when you add the first custom scheme to an app or need the exact registration snippets for both platforms.",
      "ប្រើពេលអ្នកបន្ថែម scheme ផ្ទាល់ខ្លួនដំបូងទៅកម្មវិធី ឬត្រូវការកូដចុះបញ្ជីពិតប្រាកដសម្រាប់ទាំងពីរវេទិកា។",
    ],
    lim: limit(
      "There is no registry that makes a custom scheme yours (the IANA list covers only a few), so choose a specific name such as com-example-app and never put secrets or one-time codes in these links. They can be hijacked by another app that claims the same scheme.",
      "គ្មានបញ្ជីណាធ្វើឲ្យ scheme ផ្ទាល់ខ្លួនជារបស់អ្នកទេ (បញ្ជី IANA គ្របដណ្តប់តែបន្តិច) ដូច្នេះជ្រើសឈ្មោះជាក់លាក់ដូច com-example-app ហើយកុំដាក់អាថ៌កំបាំង ឬលេខកូដមួយដងក្នុងតំណទាំងនេះ។ វាអាចត្រូវបានលួចដោយកម្មវិធីផ្សេងដែលទាមទារ scheme ដូចគ្នា។",
    ),
    input: false,
    opts: [
      tx("scheme", "com-example-app", "App URL scheme (letters, digits, + - .).", "scheme URL កម្មវិធី (អក្សរ លេខ + - .)។"),
      tx("host", "open", "Host part (the action or screen).", "ផ្នែក host (សកម្មភាព ឬអេក្រង់)។"),
      tx("path", "/item/7", "Path.", "path។"),
      ta("params", "Query parameters as name=value lines.", "ប៉ារ៉ាម៉ែត្រ query ជាបន្ទាត់ name=value។", "source=email"),
    ],
    s: [
      { scheme: "com-example-app", host: "open", path: "/item/7", params: "source=email" },
      { scheme: "myshop", host: "", path: "", params: "" },
    ],
    rel: ["deep-link-generator", "universal-link-generator", "android-app-link-generator"],
    refs: ["rfc3986", "iana-uri-schemes", "apple-universal-links"],
    run: (o) => {
      const scheme = schemeOf(o);
      const link = buildUri({ scheme, host: str(o, "host"), path: str(o, "path"), params: pairsOf(o, "params"), idn: false });
      const warnings = [] as string[];
      if (RESERVED_SCHEMES.has(scheme)) warnings.push("reservedScheme");
      if (scheme.length < 6) warnings.push("shortSchemeEasyToCollide");
      return {
        link,
        warnings,
        iosInfoPlist: `<key>CFBundleURLTypes</key>\n<array>\n  <dict>\n    <key>CFBundleURLSchemes</key>\n    <array>\n      <string>${scheme}</string>\n    </array>\n  </dict>\n</array>`,
        androidIntentFilter: `<intent-filter>\n  <action android:name="android.intent.action.VIEW" />\n  <category android:name="android.intent.category.DEFAULT" />\n  <category android:name="android.intent.category.BROWSABLE" />\n  <data android:scheme="${scheme}"${str(o, "host") ? ` android:host="${str(o, "host")}"` : ""} />\n</intent-filter>`,
      };
    },
  }),
  "file-url-generator": mk({
    kh: "កម្មវិធីបង្កើត URL ឯកសារ",
    ov: [
      "Converts file system paths into file: URLs (RFC 8089): POSIX paths, Windows drive paths (C:\\dir\\a.txt) and UNC paths (\\\\server\\share\\a.txt), with spaces and Unicode percent-encoded.",
      "បំប្លែង path ប្រព័ន្ធឯកសារទៅជា URL file: (RFC 8089)៖ path POSIX path ដ្រាយ Windows (C:\\dir\\a.txt) និង path UNC (\\\\server\\share\\a.txt) ជាមួយចន្លោះ និង Unicode ដែល percent-encode។",
    ],
    use: [
      "Use it for local documentation links, test fixtures and config files that need file:/// addresses.",
      "ប្រើសម្រាប់តំណឯកសារក្នុងម៉ាស៊ីន ទិន្នន័យសាកល្បង និងឯកសារកំណត់ដែលត្រូវការអាសយដ្ឋាន file:///។",
    ],
    lim: limit(
      "Browsers restrict file: links from web pages and treat the host part differently; the result is syntactically correct per RFC 8089 but whether it opens depends on the application. Relative paths are rejected because a file URL needs an absolute path.",
      "កម្មវិធីរុករកដាក់កម្រិតតំណ file: ពីទំព័រគេហទំព័រ ហើយចាត់ទុកផ្នែក host ខុសគ្នា; លទ្ធផលត្រឹមត្រូវតាមវាក្យសម្ព័ន្ធ RFC 8089 ប៉ុន្តែថាតើវាបើកបានឬអត់អាស្រ័យលើកម្មវិធី។ path ធៀបត្រូវបានបដិសេធ ព្រោះ URL ឯកសារត្រូវការ path ពេញ។",
      { bulk: true },
    ),
    opts: [
      se(
        "os",
        ["auto", "posix", "windows"],
        "auto",
        "How to read the paths: auto detects C:\\ and \\\\ forms.",
        "របៀបអានផ្លូវ៖ auto រកឃើញទម្រង់ C:\\ និង \\\\។",
      ),
    ],
    s: [
      { input: "/home/me/My Documents/report #1.pdf\nC:\\Users\\Me\\Désktop\\a.txt\n\\\\server\\share\\dir\\file.txt" },
      { input: "/tmp/ñ/ü.txt", os: "posix" },
    ],
    rel: ["url-builder", "uri-builder", "url-path-builder"],
    refs: ["rfc8089", "rfc3986"],
    run: (o, text) => {
      const os = o.choice("os", ["auto", "posix", "windows"], "auto");
      const rows = readLines(text, true).map((p) => {
        const win = os === "windows" || (os === "auto" && (/^[A-Za-z]:[\\/]/.test(p) || p.startsWith("\\\\")));
        if (win) {
          const unc = /^\\\\([^\\/]+)[\\/](.*)$/.exec(p);
          if (unc)
            return `file://${enc(unc[1]).replace(/%2E/g, ".")}/${unc[2]
              .split(/[\\/]/)
              .map((s) => encodeComponent(s, "segment", false))
              .join("/")}`;
          const m = /^([A-Za-z]):[\\/](.*)$/.exec(p);
          if (!m) return fail("pathNotAbsolute", { path: p.slice(0, 60) });
          return `file:///${m[1]}:/${m[2]
            .split(/[\\/]/)
            .map((s) => encodeComponent(s, "segment", false))
            .join("/")}`;
        }
        if (!p.startsWith("/")) return fail("pathNotAbsolute", { path: p.slice(0, 60) });
        return `file://${p
          .split("/")
          .map((s) => encodeComponent(s, "segment", false))
          .join("/")}`;
      });
      return out(rows.join("\n"), "file-urls.txt", { count: rows.length });
    },
  }),
  "mailto-link-generator": mk({
    kh: "កម្មវិធីបង្កើតតំណ mailto",
    ov: [
      "Builds an RFC 6068 mailto: link with several recipients, cc, bcc, subject and body (line breaks become %0D%0A), and can also print the ready HTML anchor.",
      "បង្កើតតំណ mailto: តាម RFC 6068 ជាមួយអ្នកទទួលច្រើន cc bcc ប្រធានបទ និងខ្លឹមសារ (ការបំបែកបន្ទាត់ក្លាយជា %0D%0A) ហើយអាចបោះពុម្ព HTML anchor ដែលរួចរាល់ផងដែរ។",
    ],
    use: [
      "Use it for contact buttons and support links so the subject and body arrive pre-filled and correctly escaped.",
      "ប្រើសម្រាប់ប៊ូតុងទំនាក់ទំនង និងតំណជំនួយ ដើម្បីឲ្យប្រធានបទ និងខ្លឹមសារមកដល់បំពេញរួច និង escape ត្រឹមត្រូវ។",
    ],
    lim: limit(
      "Addresses are only checked for a plausible shape, not for existence. Mail clients cut very long links (keep the body short; about 2,000 characters is a safe ceiling) and some ignore body or bcc. Putting an address on a public page invites spam harvesting.",
      "អាសយដ្ឋានត្រូវបានពិនិត្យតែរូបរាងសមហេតុផលប៉ុណ្ណោះ មិនមែនការមានពិតទេ។ កម្មវិធីអ៊ីមែលកាត់តំណវែងខ្លាំង (រក្សាខ្លឹមសារខ្លី; ប្រហែល ២,០០០ តួអក្សរជាដែនកំណត់សុវត្ថិភាព) ហើយខ្លះមិនអើពើ body ឬ bcc។ ការដាក់អាសយដ្ឋានលើទំព័រសាធារណៈអញ្ជើញការប្រមូលសារឥតបានការ។",
    ),
    input: false,
    opts: [
      ta("to", "Recipients, one address per line or comma-separated.", "អ្នកទទួល មួយអាសយដ្ឋានក្នុងមួយបន្ទាត់ ឬបំបែកដោយក្បៀស។", "support@example.com"),
      tx("cc", "", "Cc addresses (comma-separated).", "អាសយដ្ឋាន cc (បំបែកដោយក្បៀស)។"),
      tx("bcc", "", "Bcc addresses (comma-separated).", "អាសយដ្ឋាន bcc (បំបែកដោយក្បៀស)។"),
      tx("subject", "Help with my order", "Subject.", "ប្រធានបទ។"),
      ta("body", "Message body (line breaks are kept).", "ខ្លឹមសារសារ (ការបំបែកបន្ទាត់ត្រូវបានរក្សា)។", "Hello,\nOrder number: 1234"),
      se("format", ["url", "html"], "url", "Output the bare link or an HTML anchor.", "បោះពុម្ពតំណទទេ ឬ HTML anchor។"),
    ],
    s: [
      { to: "support@example.com", subject: "Help with my order", body: "Hello,\nOrder number: 1234", format: "url" },
      { to: "a@example.com\nb@example.org", cc: "boss@example.com", bcc: "", subject: "Meeting & notes", body: "", format: "html" },
    ],
    rel: ["telephone-link-generator", "sms-link-generator", "uri-builder"],
    refs: ["rfc6068"],
    run: (o) => {
      const list = (s: string): string[] =>
        s
          .split(/[\n,;]/)
          .map((x) => x.trim())
          .filter(Boolean);
      const to = list(str(o, "to"));
      const cc = list(str(o, "cc"));
      const bcc = list(str(o, "bcc"));
      for (const a of [...to, ...cc, ...bcc]) if (!EMAIL.test(a)) fail("badEmail", { email: a.slice(0, 80) });
      if (to.length + cc.length + bcc.length === 0) fail("needRecipient");
      const addr = (a: string): string => {
        const i = a.lastIndexOf("@");
        return `${enc(a.slice(0, i)).replace(/%2B/g, "+")}@${a.slice(i + 1)}`;
      };
      const hf: string[] = [];
      if (cc.length) hf.push(`cc=${cc.map(addr).join(",")}`);
      if (bcc.length) hf.push(`bcc=${bcc.map(addr).join(",")}`);
      const subject = o.str("subject", "", false, null, 10_000) ?? "";
      const body = (o.str("body", "", false, null, 100_000) ?? "").replace(/\r\n|\r|\n/g, "\r\n");
      if (subject) hf.push(`subject=${enc(subject.replace(/[\r\n]+/g, " "))}`);
      if (body) hf.push(`body=${enc(body)}`);
      const url = `mailto:${to.map(addr).join(",")}${hf.length ? `?${hf.join("&")}` : ""}`;
      const html = `<a href="${url.replace(/&/g, "&amp;")}">${(to[0] ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;")}</a>`;
      return out(o.choice("format", ["url", "html"], "url") === "html" ? html : url, "mailto.txt", {
        length: url.length,
        longLink: url.length > 2000,
      });
    },
  }),
  "telephone-link-generator": mk({
    kh: "កម្មវិធីបង្កើតតំណទូរស័ព្ទ",
    ov: [
      "Builds an RFC 3966 tel: link from phone numbers, one per line: global numbers (+85512345678) with visual separators, an extension (;ext=) and, for local numbers, the required phone-context.",
      "បង្កើតតំណ tel: តាម RFC 3966 ពីលេខទូរស័ព្ទ មួយក្នុងមួយបន្ទាត់៖ លេខសកល (+85512345678) ជាមួយសញ្ញាបំបែកមើលឃើញ ផ្នែកបន្ថែម (;ext=) និងសម្រាប់លេខក្នុងស្រុក phone-context ដែលត្រូវការ។",
    ],
    use: ["Use it for click-to-call buttons on mobile pages and in emails.", "ប្រើសម្រាប់ប៊ូតុងចុចដើម្បីហៅលើទំព័រទូរស័ព្ទ និងក្នុងអ៊ីមែល។"],
    lim: limit(
      "The tool checks the shape (up to 15 digits for a global number, E.164) and not whether the number exists or belongs to a country format. Some desktop browsers have no handler for tel:, and without a + or a phone-context the number only works in the country of the caller.",
      "ឧបករណ៍ពិនិត្យរូបរាង (រហូតដល់ ១៥ ខ្ទង់សម្រាប់លេខសកល E.164) មិនមែនថាលេខមានពិត ឬជាកម្មសិទ្ធិនៃទម្រង់ប្រទេសទេ។ កម្មវិធីរុករកកុំព្យូទ័រខ្លះគ្មានអ្នកគ្រប់គ្រងសម្រាប់ tel: ហើយបើគ្មាន + ឬ phone-context លេខដំណើរការតែក្នុងប្រទេសរបស់អ្នកហៅ។",
      { bulk: true },
    ),
    opts: [
      tx("extension", "", "Extension digits appended as ;ext=.", "លេខផ្នែកបន្ថែមបន្ថែមជា ;ext=។"),
      tx(
        "phoneContext",
        "",
        "For numbers without +, the context (a country code like +855 or a domain).",
        "សម្រាប់លេខគ្មាន + បរិបទ (លេខកូដប្រទេសដូច +855 ឬដែន)។",
      ),
      bo(
        "keepSeparators",
        false,
        "Keep - . ( ) separators from the input instead of removing them.",
        "រក្សាសញ្ញាបំបែក - . ( ) ពីទិន្នន័យជំនួសឲ្យលុប។",
      ),
      se("format", ["url", "html"], "url", "Bare link or HTML anchor.", "តំណទទេ ឬ HTML anchor។"),
    ],
    s: [
      { input: "+855 12 345 678\n+1 (415) 555-0100", extension: "42" },
      { input: "012 345 678", phoneContext: "+855", keepSeparators: true, format: "html" },
    ],
    rel: ["sms-link-generator", "whatsapp-link-generator", "mailto-link-generator"],
    refs: ["rfc3966"],
    run: (o, text) => {
      const ext = digits(str(o, "extension"));
      const ctx = str(o, "phoneContext");
      const rows = readLines(text, true).map((raw) => {
        const global = raw.trim().startsWith("+");
        const dg = digits(raw);
        if (dg.length < 3 || dg.length > 15) fail("badPhone", { value: raw.slice(0, 30) });
        if (/[^\d\s().+-]/.test(raw)) fail("badPhone", { value: raw.slice(0, 30) });
        if (!global && !ctx) fail("needPhoneContext", { value: raw.slice(0, 30) });
        const body = o.bool("keepSeparators", false) ? raw.trim().replace(/\s+/g, "-").replace(/-{2,}/g, "-") : (global ? "+" : "") + dg;
        const url = `tel:${body}${ext ? `;ext=${ext}` : ""}${global ? "" : `;phone-context=${ctx}`}`;
        return o.choice("format", ["url", "html"], "url") === "html" ? `<a href="${url}">${raw.trim()}</a>` : url;
      });
      return out(rows.join("\n"), "tel.txt", { count: rows.length });
    },
  }),
  "sms-link-generator": mk({
    kh: "កម្មវិធីបង្កើតតំណ SMS",
    ov: [
      "Builds an RFC 5724 sms: link with one or more recipients and a pre-filled message, in the standard form (?body=) or the older iOS form (&body=).",
      "បង្កើតតំណ sms: តាម RFC 5724 ជាមួយអ្នកទទួលមួយ ឬច្រើន និងសារបំពេញរួច ក្នុងទម្រង់ស្តង់ដារ (?body=) ឬទម្រង់ iOS ចាស់ (&body=)។",
    ],
    use: [
      "Use it for share-by-text buttons, verification reminders and support shortcuts.",
      "ប្រើសម្រាប់ប៊ូតុងចែករំលែកតាមសារ ការរំលឹកផ្ទៀងផ្ទាត់ និងផ្លូវកាត់ជំនួយ។",
    ],
    lim: limit(
      "Phones differ: Android and current iOS accept ?body=, older iOS wanted &body= (or ;body=), and some clients ignore multiple recipients. Desktop browsers usually have no SMS handler. Carrier charges apply to the sender.",
      "ទូរស័ព្ទខុសគ្នា៖ Android និង iOS បច្ចុប្បន្នទទួល ?body= iOS ចាស់ត្រូវការ &body= (ឬ ;body=) ហើយកម្មវិធីខ្លះមិនអើពើអ្នកទទួលច្រើន។ កម្មវិធីរុករកកុំព្យូទ័រជាធម្មតាគ្មានអ្នកគ្រប់គ្រង SMS។ ថ្លៃអ្នកដឹកជញ្ជូនអនុវត្តលើអ្នកផ្ញើ។",
    ),
    input: false,
    opts: [
      ta(
        "recipients",
        "Phone numbers, one per line (digits with an optional leading +).",
        "លេខទូរស័ព្ទ មួយក្នុងមួយបន្ទាត់ (ខ្ទង់ ជាមួយ + ជាជម្រើស)។",
        "+85512345678",
      ),
      ta("body", "Message text.", "អត្ថបទសារ។", "Hello from our site!"),
      se("style", ["standard", "ios"], "standard", "standard uses ?body=, ios uses &body=.", "standard ប្រើ ?body= ios ប្រើ &body=។"),
    ],
    s: [
      { recipients: "+85512345678", body: "Hello from our site!", style: "standard" },
      { recipients: "+14155550100\n+14155550101", body: "Meet at 5, café?", style: "ios" },
    ],
    rel: ["telephone-link-generator", "whatsapp-link-generator", "mailto-link-generator"],
    refs: ["rfc5724"],
    run: (o) => {
      const rec = listOpt(o, "recipients").map((r) => {
        if (!/^\+?[\d\s().-]{3,25}$/.test(r) || digits(r).length > 15) fail("badPhone", { value: r.slice(0, 30) });
        return (r.startsWith("+") ? "+" : "") + digits(r);
      });
      if (rec.length === 0) fail("needRecipient");
      const body = o.str("body", "", false, null, 10_000) ?? "";
      const url = `sms:${rec.join(",")}${body ? `${o.choice("style", ["standard", "ios"], "standard") === "ios" ? "&" : "?"}body=${enc(body)}` : ""}`;
      return out(url, "sms.txt", { recipients: rec.length });
    },
  }),
  "whatsapp-link-generator": mk({
    kh: "កម្មវិធីបង្កើតតំណ WhatsApp",
    ov: [
      "Builds a WhatsApp click-to-chat link for a phone number with an optional pre-filled message: https://wa.me/<number>?text=..., the api.whatsapp.com form or the whatsapp:// app scheme. Without a number it makes a share link.",
      "បង្កើតតំណ click-to-chat របស់ WhatsApp សម្រាប់លេខទូរស័ព្ទជាមួយសារបំពេញរួចជាជម្រើស៖ https://wa.me/<number>?text=... ទម្រង់ api.whatsapp.com ឬ scheme កម្មវិធី whatsapp://។ បើគ្មានលេខ វាបង្កើតតំណចែករំលែក។",
    ],
    use: ["Use it for contact buttons on websites, QR codes and email signatures.", "ប្រើសម្រាប់ប៊ូតុងទំនាក់ទំនងលើគេហទំព័រ QR code និងហត្ថលេខាអ៊ីមែល។"],
    lim: limit(
      "The number must be in full international format without +, spaces or leading zeros (the tool strips them, it cannot add a missing country code). The link format is defined by WhatsApp and may change; the number is not checked against WhatsApp accounts.",
      "លេខត្រូវមានទម្រង់អន្តរជាតិពេញលេញដោយគ្មាន + ចន្លោះ ឬសូន្យនៅខាងមុខ (ឧបករណ៍លុបវា វាមិនអាចបន្ថែមលេខកូដប្រទេសដែលបាត់ទេ)។ ទម្រង់តំណត្រូវបានកំណត់ដោយ WhatsApp ហើយអាចផ្លាស់ប្តូរ; លេខមិនត្រូវបានពិនិត្យនឹងគណនី WhatsApp ទេ។",
    ),
    input: false,
    opts: [
      tx(
        "phone",
        "+855 12 345 678",
        "Phone number with country code (empty for a share link).",
        "លេខទូរស័ព្ទជាមួយលេខកូដប្រទេស (ទទេសម្រាប់តំណចែករំលែក)។",
      ),
      ta("text", "Pre-filled message.", "សារបំពេញរួច។", "Hello, I have a question."),
      se(
        "format",
        ["wa.me", "api", "app"],
        "wa.me",
        "wa.me link, api.whatsapp.com link or whatsapp:// app link.",
        "តំណ wa.me តំណ api.whatsapp.com ឬតំណកម្មវិធី whatsapp://។",
      ),
    ],
    s: [
      { phone: "+855 12 345 678", text: "Hello, I have a question.", format: "wa.me" },
      { phone: "", text: "Check this out: https://example.com", format: "api" },
    ],
    rel: ["telegram-link-generator", "sms-link-generator", "qr-code-url-generator"],
    refs: ["whatsapp-chat-link", "rfc3986"],
    run: (o) => {
      let num = digits(str(o, "phone")).replace(/^0+/, "");
      if (str(o, "phone") !== "" && (num.length < 6 || num.length > 15)) fail("badPhone", { value: str(o, "phone").slice(0, 30) });
      if (str(o, "phone") === "") num = "";
      const text = o.str("text", "", false, null, 10_000) ?? "";
      const fmt = o.choice("format", ["wa.me", "api", "app"], "wa.me");
      const q = (k: string, v: string): string => (v ? `${k}=${enc(v)}` : "");
      const url =
        fmt === "wa.me"
          ? `https://wa.me/${num}${text ? `?${q("text", text)}` : ""}`
          : fmt === "api"
            ? `https://api.whatsapp.com/send${num || text ? "?" : ""}${[num ? `phone=${num}` : "", q("text", text)].filter(Boolean).join("&")}`
            : `whatsapp://send${num || text ? "?" : ""}${[num ? `phone=${num}` : "", q("text", text)].filter(Boolean).join("&")}`;
      return out(url, "whatsapp.txt");
    },
  }),
  "telegram-link-generator": mk({
    kh: "កម្មវិធីបង្កើតតំណ Telegram",
    ov: [
      "Builds Telegram links: a profile or channel (t.me/name), a bot start link with a payload (?start=), a share link with URL and text, a phone number link and the tg://resolve app link.",
      "បង្កើតតំណ Telegram៖ ប្រវត្តិរូប ឬឆាណែល (t.me/name) តំណចាប់ផ្តើម bot ជាមួយ payload (?start=) តំណចែករំលែកជាមួយ URL និងអត្ថបទ តំណលេខទូរស័ព្ទ និងតំណកម្មវិធី tg://resolve។",
    ],
    use: [
      "Use it for support buttons, bot onboarding links and share-to-Telegram buttons.",
      "ប្រើសម្រាប់ប៊ូតុងជំនួយ តំណណែនាំ bot និងប៊ូតុងចែករំលែកទៅ Telegram។",
    ],
    lim: limit(
      "Usernames are checked against Telegram's public rules (5 to 32 letters, digits and underscores, starting with a letter) but not looked up; start payloads allow A-Z a-z 0-9 _ - up to 64 characters. The link formats follow Telegram's documentation and can change.",
      "ឈ្មោះអ្នកប្រើត្រូវបានពិនិត្យតាមច្បាប់សាធារណៈរបស់ Telegram (អក្សរ ខ្ទង់ និង underscore ៥ ដល់ ៣២ ចាប់ផ្តើមដោយអក្សរ) ប៉ុន្តែមិនត្រូវបានស្វែងរកទេ; payload ចាប់ផ្តើមអនុញ្ញាត A-Z a-z 0-9 _ - រហូតដល់ ៦៤ តួអក្សរ។ ទម្រង់តំណធ្វើតាមឯកសាររបស់ Telegram ហើយអាចផ្លាស់ប្តូរ។",
    ),
    input: false,
    opts: [
      se("type", ["profile", "botStart", "share", "phone", "app"], "profile", "Kind of link.", "ប្រភេទតំណ។"),
      tx("username", "example_bot", "Username without @ (profile, botStart, app).", "ឈ្មោះអ្នកប្រើដោយគ្មាន @ (profile, botStart, app)។"),
      tx("payload", "promo_2026", "Start payload for botStart.", "payload ចាប់ផ្តើមសម្រាប់ botStart។"),
      tx("shareUrl", "https://example.com", "URL to share (share).", "URL ដែលត្រូវចែករំលែក (share)។"),
      tx("shareText", "Look at this", "Text to share (share).", "អត្ថបទដែលត្រូវចែករំលែក (share)។"),
      tx("phone", "+85512345678", "Phone number (phone).", "លេខទូរស័ព្ទ (phone)។"),
    ],
    s: [
      { type: "botStart", username: "example_bot", payload: "promo_2026" },
      { type: "share", shareUrl: "https://example.com/a?b=1", shareText: "Look at this" },
    ],
    rel: ["whatsapp-link-generator", "sms-link-generator", "qr-code-url-generator"],
    refs: ["telegram-links"],
    run: (o) => {
      const t = o.choice("type", ["profile", "botStart", "share", "phone", "app"], "profile");
      const user = str(o, "username").replace(/^@/, "");
      const needUser = (): void => {
        if (!/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(user)) fail("badUsername", { value: user.slice(0, 40) });
      };
      if (t === "profile") {
        needUser();
        return out(`https://t.me/${user}`, "telegram.txt");
      }
      if (t === "botStart") {
        needUser();
        const p = str(o, "payload");
        if (p && !/^[A-Za-z0-9_-]{1,64}$/.test(p)) fail("badPayload");
        return out(`https://t.me/${user}${p ? `?start=${p}` : ""}`, "telegram.txt");
      }
      if (t === "app") {
        needUser();
        return out(`tg://resolve?domain=${user}`, "telegram.txt");
      }
      if (t === "phone") {
        const d = digits(str(o, "phone"));
        if (d.length < 6 || d.length > 15) fail("badPhone", { value: str(o, "phone").slice(0, 30) });
        return out(`https://t.me/+${d}`, "telegram.txt");
      }
      const u = str(o, "shareUrl");
      if (!/^https?:\/\//i.test(u)) fail("httpOnly");
      const text = o.str("shareText", "", false, null, 4000) ?? "";
      return out(`https://t.me/share/url?url=${enc(u)}${text ? `&text=${enc(text)}` : ""}`, "telegram.txt");
    },
  }),
  "google-maps-link-generator": mk({
    kh: "កម្មវិធីបង្កើតតំណ Google Maps",
    ov: [
      "Builds official Google Maps URLs (api=1): search for a place or coordinates, directions with origin, destination, waypoints and travel mode, a map view at a zoom level, and Street View.",
      "បង្កើត URL Google Maps ផ្លូវការ (api=1)៖ ស្វែងរកទីកន្លែង ឬកូអរដោនេ ទិសដៅជាមួយប្រភព គោលដៅ ចំណុចឆ្លងកាត់ និងរបៀបធ្វើដំណើរ ទិដ្ឋភាពផែនទីតាមកម្រិតពង្រីក និង Street View។",
    ],
    use: [
      "Use it for store locators, event pages and delivery emails: one link opens the Maps app on phones or the website on desktops.",
      "ប្រើសម្រាប់កន្លែងស្វែងរកហាង ទំព័រព្រឹត្តិការណ៍ និងអ៊ីមែលដឹកជញ្ជូន៖ តំណមួយបើកកម្មវិធី Maps លើទូរស័ព្ទ ឬគេហទំព័រលើកុំព្យូទ័រ។",
    ],
    lim: limit(
      "The URLs follow the documented Maps URLs format; the tool does not look up the place, so a misspelled address simply fails on Google's side. Coordinates are checked for range (latitude -90 to 90, longitude -180 to 180). Other map providers use different formats.",
      "URL ធ្វើតាមទម្រង់ Maps URLs ដែលបានចងក្រងឯកសារ; ឧបករណ៍មិនស្វែងរកទីកន្លែងទេ ដូច្នេះអាសយដ្ឋានសរសេរខុសគ្រាន់តែបរាជ័យនៅខាង Google។ កូអរដោនេត្រូវបានពិនិត្យជួរ (រយៈទទឹង -90 ដល់ 90 រយៈបណ្តោយ -180 ដល់ 180)។ អ្នកផ្តល់ផែនទីផ្សេងប្រើទម្រង់ផ្សេង។",
    ),
    input: false,
    opts: [
      se("type", ["search", "directions", "view", "streetView"], "search", "Kind of Maps link.", "ប្រភេទតំណ Maps។"),
      tx("query", "Angkor Wat, Siem Reap", "Search text, address or lat,lng (search).", "អត្ថបទស្វែងរក អាសយដ្ឋាន ឬ lat,lng (search)។"),
      tx(
        "origin",
        "",
        "Directions start (address or lat,lng); empty uses the user's location.",
        "ចំណុចចាប់ផ្តើមទិសដៅ (អាសយដ្ឋាន ឬ lat,lng); ទទេប្រើទីតាំងអ្នកប្រើ។",
      ),
      tx("destination", "Phnom Penh", "Directions destination.", "គោលដៅទិសដៅ។"),
      ta("waypoints", "Waypoints, one per line (directions).", "ចំណុចឆ្លងកាត់ មួយក្នុងមួយបន្ទាត់ (directions)។"),
      se("travelMode", ["driving", "walking", "bicycling", "transit"], "driving", "Travel mode (directions).", "របៀបធ្វើដំណើរ (directions)។"),
      tx("center", "13.4125,103.8670", "lat,lng for view and streetView.", "lat,lng សម្រាប់ view និង streetView។"),
      nu("zoom", 15, 0, 21, "Zoom level 0 to 21 (view).", "កម្រិតពង្រីក ០ ដល់ ២១ (view)។"),
    ],
    s: [
      { type: "search", query: "Angkor Wat, Siem Reap" },
      { type: "directions", origin: "Siem Reap", destination: "Phnom Penh", waypoints: "Kampong Thom", travelMode: "driving" },
    ],
    rel: ["qr-code-url-generator", "calendar-event-link-generator", "url-builder"],
    refs: ["google-maps-urls"],
    run: (o) => {
      const t = o.choice("type", ["search", "directions", "view", "streetView"], "search");
      const latlng = (s: string): void => {
        const m = /^(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)$/.exec(s);
        if (!m || Math.abs(Number(m[1])) > 90 || Math.abs(Number(m[2])) > 180) fail("badCoordinates", { value: s.slice(0, 40) });
      };
      const base = "https://www.google.com/maps";
      const mk2 = (path: string, p: [string, string][]): string =>
        `${base}/${path}?api=1${p
          .filter(([, v]) => v !== "")
          .map(([k, v]) => `&${k}=${enc(v).replace(/%2C/g, ",")}`)
          .join("")}`;
      if (t === "search") {
        const q = str(o, "query");
        if (!q) fail("emptyInput", { name: "query" });
        return out(mk2("search/", [["query", q]]), "maps.txt");
      }
      if (t === "directions") {
        const d = str(o, "destination");
        if (!d) fail("emptyInput", { name: "destination" });
        const w = listOpt(o, "waypoints").join("|");
        return out(
          mk2("dir/", [
            ["origin", str(o, "origin")],
            ["destination", d],
            ["travelmode", o.choice("travelMode", ["driving", "walking", "bicycling", "transit"], "driving")],
            ["waypoints", w],
          ]).replace(/%7C/g, "%7C"),
          "maps.txt",
        );
      }
      const c = str(o, "center");
      latlng(c);
      if (t === "view")
        return out(`${base}/@?api=1&map_action=map&center=${c.replace(/\s/g, "")}&zoom=${o.int("zoom", 15, 0, 21)}`, "maps.txt");
      return out(`${base}/@?api=1&map_action=pano&viewpoint=${c.replace(/\s/g, "")}`, "maps.txt");
    },
  }),
  "calendar-event-link-generator": mk({
    kh: "កម្មវិធីបង្កើតតំណព្រឹត្តិការណ៍ប្រតិទិន",
    ov: [
      "Builds add-to-calendar links for Google Calendar, Outlook.com, Microsoft 365 and Yahoo, or an RFC 5545 .ics file text, from a title, start and end time, location and description. Times with Z or an offset are converted to UTC.",
      "បង្កើតតំណបន្ថែមទៅប្រតិទិនសម្រាប់ Google Calendar, Outlook.com, Microsoft 365 និង Yahoo ឬអត្ថបទឯកសារ .ics តាម RFC 5545 ពីចំណងជើង ពេលចាប់ផ្តើមនិងបញ្ចប់ ទីតាំង និងការពិពណ៌នា។ ពេលដែលមាន Z ឬ offset ត្រូវបានបំប្លែងទៅ UTC។",
    ],
    use: [
      "Use it for event pages, webinars and reminder emails so attendees save the event with one click.",
      "ប្រើសម្រាប់ទំព័រព្រឹត្តិការណ៍ សិក្ខាសាលាតាមអ៊ីនធឺណិត និងអ៊ីមែលរំលឹក ដើម្បីឲ្យអ្នកចូលរួមរក្សាទុកព្រឹត្តិការណ៍ដោយចុចតែមួយ។",
    ],
    lim: limit(
      "Provider link formats are not standards and can change; Google, Outlook and Yahoo template links are widely used but undocumented in places. A time without Z or an offset is passed as a floating local time (with the time zone name for Google and ICS), and Outlook and Yahoo then use the viewer's zone. No recurrence rules are generated.",
      "ទម្រង់តំណរបស់អ្នកផ្តល់មិនមែនជាស្តង់ដារទេ ហើយអាចផ្លាស់ប្តូរ; តំណគំរូ Google, Outlook និង Yahoo ត្រូវបានប្រើយ៉ាងទូលំទូលាយ ប៉ុន្តែគ្មានឯកសារក្នុងកន្លែងខ្លះ។ ពេលគ្មាន Z ឬ offset ត្រូវបានបញ្ជូនជាពេលក្នុងស្រុកអណ្តែត (ជាមួយឈ្មោះល្វែងម៉ោងសម្រាប់ Google និង ICS) ហើយ Outlook និង Yahoo ប្រើល្វែងម៉ោងរបស់អ្នកមើល។ គ្មានច្បាប់កើតឡើងវិញត្រូវបានបង្កើតទេ។",
    ),
    input: false,
    volatile: true,
    opts: [
      se(
        "provider",
        ["google", "outlook", "office365", "yahoo", "ics"],
        "google",
        "Calendar provider or ics text.",
        "អ្នកផ្តល់ប្រតិទិន ឬអត្ថបទ ics។",
      ),
      tx("title", "Team meeting", "Event title.", "ចំណងជើងព្រឹត្តិការណ៍។"),
      tx(
        "start",
        "2026-03-04T09:00:00Z",
        "Start time (ISO 8601, for example 2026-03-04T09:00:00Z or 2026-03-04T09:00).",
        "ពេលចាប់ផ្តើម (ISO 8601 ឧទាហរណ៍ 2026-03-04T09:00:00Z ឬ 2026-03-04T09:00)។",
      ),
      tx("end", "2026-03-04T10:00:00Z", "End time (ISO 8601).", "ពេលបញ្ចប់ (ISO 8601)។"),
      bo(
        "allDay",
        false,
        "All-day event (dates only; the end date is the last day).",
        "ព្រឹត្តិការណ៍ពេញមួយថ្ងៃ (តែកាលបរិច្ឆេទ; ថ្ងៃបញ្ចប់ជាថ្ងៃចុងក្រោយ)។",
      ),
      tx("location", "", "Location.", "ទីតាំង។"),
      ta("description", "Description.", "ការពិពណ៌នា។"),
      tx(
        "timeZone",
        "",
        "IANA time zone for times without Z or offset (for example Asia/Phnom_Penh).",
        "ល្វែងម៉ោង IANA សម្រាប់ពេលគ្មាន Z ឬ offset (ឧទាហរណ៍ Asia/Phnom_Penh)។",
      ),
    ],
    s: [
      {
        provider: "google",
        title: "Team meeting",
        start: "2026-03-04T09:00:00Z",
        end: "2026-03-04T10:00:00Z",
        location: "Room 4",
        description: "Quarterly planning",
      },
      { provider: "ics", title: "Launch, day 1", start: "2026-06-01", end: "2026-06-02", allDay: true, description: "Line 1\nLine 2" },
    ],
    rel: ["google-maps-link-generator", "mailto-link-generator", "qr-code-url-generator"],
    refs: ["rfc5545"],
    run: (o) => {
      const title = str(o, "title");
      if (!title) fail("emptyInput", { name: "title" });
      const all = o.bool("allDay", false);
      const a = moment(str(o, "start"), "start");
      const b = moment(str(o, "end"), "end");
      const tz = str(o, "timeZone");
      if (tz) {
        try {
          new Intl.DateTimeFormat("en", { timeZone: tz });
        } catch {
          fail("badTimeZone", { value: tz });
        }
      }
      const day = (m: Moment, plus = 0): string => {
        const s = stamp(m).slice(0, 8);
        if (!plus) return s;
        const d = new Date(Date.UTC(Number(s.slice(0, 4)), Number(s.slice(4, 6)) - 1, Number(s.slice(6, 8)) + plus));
        return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
      };
      const loc = str(o, "location");
      const desc = o.str("description", "", false, null, 20_000) ?? "";
      const p = o.choice("provider", ["google", "outlook", "office365", "yahoo", "ics"], "google");
      const dashed = (m: Moment): string =>
        m.utc
          ? m.utc.toISOString().slice(0, 19) + "Z"
          : `${(m.local as string).slice(0, 4)}-${(m.local as string).slice(4, 6)}-${(m.local as string).slice(6, 8)}T${(m.local as string).slice(9, 11)}:${(m.local as string).slice(11, 13)}:${(m.local as string).slice(13, 15)}`;
      if (p === "google") {
        const dates = all ? `${day(a)}/${day(b, 1)}` : `${stamp(a)}/${stamp(b)}`;
        const q = serializeQuery([
          { key: "action", value: "TEMPLATE" },
          { key: "text", value: title },
          { key: "dates", value: dates },
          ...(desc ? [{ key: "details", value: desc }] : []),
          ...(loc ? [{ key: "location", value: loc }] : []),
          ...(tz && !a.utc ? [{ key: "ctz", value: tz }] : []),
        ]);
        return out(`https://calendar.google.com/calendar/render?${q.replace(/%2F/g, "/")}`, "calendar.txt");
      }
      if (p === "outlook" || p === "office365") {
        const host =
          p === "outlook"
            ? "https://outlook.live.com/calendar/0/deeplink/compose"
            : "https://outlook.office.com/calendar/0/deeplink/compose";
        const q = serializeQuery([
          { key: "path", value: "/calendar/action/compose" },
          { key: "rru", value: "addevent" },
          { key: "subject", value: title },
          { key: "startdt", value: all ? `${day(a).replace(/(\d{4})(\d{2})(\d{2})/, "$1-$2-$3")}` : dashed(a) },
          { key: "enddt", value: all ? day(b, 1).replace(/(\d{4})(\d{2})(\d{2})/, "$1-$2-$3") : dashed(b) },
          ...(all ? [{ key: "allday", value: "true" }] : []),
          ...(desc ? [{ key: "body", value: desc }] : []),
          ...(loc ? [{ key: "location", value: loc }] : []),
        ]);
        return out(`${host}?${q}`, "calendar.txt");
      }
      if (p === "yahoo") {
        const q = serializeQuery([
          { key: "v", value: "60" },
          { key: "title", value: title },
          { key: "st", value: all ? day(a) : stamp(a) },
          { key: "et", value: all ? day(b, 1) : stamp(b) },
          ...(all ? [{ key: "dur", value: "allday" }] : []),
          ...(desc ? [{ key: "desc", value: desc }] : []),
          ...(loc ? [{ key: "in_loc", value: loc }] : []),
        ]);
        return out(`https://calendar.yahoo.com/?${q}`, "calendar.txt");
      }
      const uid = `${stamp(a)}-${title.length}-${[...title].reduce((h, c) => (h * 31 + (c.codePointAt(0) as number)) >>> 0, 7)}@urltools.local`;
      const dt = (k: string, m: Moment, plus = 0): string =>
        all ? `${k};VALUE=DATE:${day(m, plus)}` : m.utc ? `${k}:${stamp(m)}` : tz ? `${k};TZID=${tz}:${stamp(m)}` : `${k}:${stamp(m)}`;
      const lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//URL Tools//Calendar Event//EN",
        "CALSCALE:GREGORIAN",
        "BEGIN:VEVENT",
        `UID:${uid}`,
        `DTSTAMP:${utcStamp(new Date())}`,
        dt("DTSTART", a),
        dt("DTEND", b, all ? 1 : 0),
        `SUMMARY:${icsEscape(title)}`,
        ...(loc ? [`LOCATION:${icsEscape(loc)}`] : []),
        ...(desc ? [`DESCRIPTION:${icsEscape(desc)}`] : []),
        "END:VEVENT",
        "END:VCALENDAR",
      ];
      return out(lines.map(fold).join("\r\n"), "event.ics", {}, "text/calendar");
    },
  }),
  "qr-code-url-generator": mk({
    kh: "កម្មវិធីបង្កើត QR code សម្រាប់ URL",
    ov: [
      "Creates a QR code image (SVG) that encodes a URL, with the error-correction level, module size, quiet zone and colors you choose. The first line of input is encoded.",
      "បង្កើតរូបភាព QR code (SVG) ដែលអ៊ិនកូដ URL ជាមួយកម្រិតកែកំហុស ទំហំម៉ូឌុល តំបន់ស្ងាត់ និងពណ៌ដែលអ្នកជ្រើស។ បន្ទាត់ដំបូងនៃទិន្នន័យត្រូវបានអ៊ិនកូដ។",
    ],
    use: [
      "Use it for posters, packaging and slides. For tracking, put a short or UTM link inside, and test the printed code with a phone before publishing.",
      "ប្រើសម្រាប់ផ្ទាំងរូបភាព កញ្ចប់ និងស្លាយ។ សម្រាប់តាមដាន សូមដាក់តំណខ្លី ឬ UTM ក្នុងវា ហើយសាកល្បងកូដដែលបោះពុម្ពជាមួយទូរស័ព្ទមុនផ្សព្វផ្សាយ។",
    ],
    lim: limit(
      "The code holds at most 2,000 bytes and bigger payloads give denser codes that are harder to scan; keep contrast high (dark on light) and the quiet zone at 4 modules or more. The QR content is only the URL text: the code does not hide or protect the link, and a scan is not a safety check of the target.",
      "កូដផ្ទុកអតិបរមា ២,០០០ បៃ ហើយទិន្នន័យធំជាងផ្តល់កូដក្រាស់ជាងដែលពិបាកស្កេន; រក្សាកម្រិតពណ៌ខ្ពស់ (ងងឹតលើភ្លឺ) និងតំបន់ស្ងាត់ ៤ ម៉ូឌុលឬច្រើនជាង។ មាតិកា QR គឺជាអត្ថបទ URL តែប៉ុណ្ណោះ៖ កូដមិនលាក់ ឬការពារតំណទេ ហើយការស្កេនមិនមែនជាការត្រួតពិនិត្យសុវត្ថិភាពនៃគោលដៅទេ។",
    ),
    opts: [
      se(
        "errorCorrection",
        ["L", "M", "Q", "H"],
        "M",
        "Error correction: L 7%, M 15%, Q 25%, H 30% of the code can be damaged.",
        "ការកែកំហុស៖ L 7% M 15% Q 25% H 30% នៃកូដអាចខូច។",
      ),
      nu("scale", 8, 1, 40, "Pixels per module.", "ភីកសែលក្នុងមួយម៉ូឌុល។"),
      nu("border", 4, 0, 16, "Quiet zone in modules.", "តំបន់ស្ងាត់ជាម៉ូឌុល។"),
      tx("dark", "#000000", "Dark module color (#RRGGBB).", "ពណ៌ម៉ូឌុលងងឹត (#RRGGBB)។"),
      tx("light", "#ffffff", "Background color (#RRGGBB).", "ពណ៌ផ្ទៃខាងក្រោយ (#RRGGBB)។"),
    ],
    s: [
      { input: "https://example.com/menu?table=5" },
      { input: "https://example.org/", errorCorrection: "H", scale: 4, border: 2, dark: "#1a1a2e", light: "#f5f5f5" },
    ],
    rel: ["whatsapp-link-generator", "deep-link-generator", "url-shortener"],
    refs: ["rfc3986"],
    run: (o, text) => {
      const line = readLines(text, true)[0];
      const dark = str(o, "dark", "#000000");
      const light = str(o, "light", "#ffffff");
      if (!COLOR.test(dark) || !COLOR.test(light)) fail("badColor");
      const svg = qrSvg(
        line,
        o.choice("errorCorrection", ["L", "M", "Q", "H"], "M"),
        o.int("scale", 8, 1, 40),
        o.int("border", 4, 0, 16),
        dark,
        light,
      );
      return out(svg, "qr.svg", { bytes: new TextEncoder().encode(line).length }, "image/svg+xml");
    },
  }),
};
