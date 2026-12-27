/* Tracking and campaign parameter tables used by the UTM and cleaner tools, plus the sensitive parameter names used by the security tools.
 * The lists are curated from public documentation; they are not complete and vendors add parameters over time. */

export type Vendor = "utm" | "google" | "facebook" | "microsoft" | "other";

export interface TrackingParam {
  /** Exact name, or prefix when `prefix` is true. */
  name: string;
  vendor: Vendor;
  prefix?: boolean;
  note: string;
}

const P = (name: string, vendor: Vendor, note: string, prefix = false): TrackingParam => ({ name, vendor, note, prefix });

export const UTM_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "utm_id",
  "utm_source_platform",
  "utm_creative_format",
  "utm_marketing_tactic",
] as const;

export const TRACKING_PARAMS: readonly TrackingParam[] = [
  P("utm_", "utm", "Google Analytics campaign parameters (utm_source, utm_medium, ...)", true),
  P("gclid", "google", "Google Ads click id"),
  P("gclsrc", "google", "Google Ads click source"),
  P("gbraid", "google", "Google Ads iOS web-to-app click id"),
  P("wbraid", "google", "Google Ads iOS app-to-web click id"),
  P("dclid", "google", "Google Display and Video 360 click id"),
  P("gad_source", "google", "Google Ads source marker"),
  P("gad_campaignid", "google", "Google Ads campaign id"),
  P("_ga", "google", "Google Analytics client id (cross-domain)"),
  P("_gl", "google", "Google Analytics cross-domain linker"),
  P("_gac_", "google", "Google Ads linker", true),
  P("srsltid", "google", "Google Merchant Center result id"),
  P("fbclid", "facebook", "Facebook click id"),
  P("fb_action_ids", "facebook", "Facebook action ids"),
  P("fb_action_types", "facebook", "Facebook action types"),
  P("fb_source", "facebook", "Facebook source"),
  P("fb_ref", "facebook", "Facebook reference"),
  P("fbadid", "facebook", "Facebook ad id"),
  P("igshid", "facebook", "Instagram share id"),
  P("igsh", "facebook", "Instagram share id"),
  P("mibextid", "facebook", "Meta in-app browser extension id"),
  P("msclkid", "microsoft", "Microsoft Advertising click id"),
  P("mc_cid", "other", "Mailchimp campaign id"),
  P("mc_eid", "other", "Mailchimp email id"),
  P("_hsenc", "other", "HubSpot encoded"),
  P("_hsmi", "other", "HubSpot message id"),
  P("hsa_", "other", "HubSpot ads", true),
  P("mkt_tok", "other", "Marketo token"),
  P("yclid", "other", "Yandex click id"),
  P("twclid", "other", "Twitter / X click id"),
  P("ttclid", "other", "TikTok click id"),
  P("li_fat_id", "other", "LinkedIn first-party ad tracking id"),
  P("epik", "other", "Pinterest click id"),
  P("scid", "other", "Snapchat click id"),
  P("ScCid", "other", "Snapchat click id"),
  P("vero_id", "other", "Vero id"),
  P("vero_conv", "other", "Vero conversion"),
  P("oly_enc_id", "other", "Omeda encoded id"),
  P("oly_anon_id", "other", "Omeda anonymous id"),
  P("s_cid", "other", "Adobe campaign id"),
  P("cid", "other", "generic campaign id"),
  P("trk", "other", "generic tracking code"),
  P("trkCampaign", "other", "LinkedIn campaign tracking"),
  P("ref_src", "other", "Twitter referral source"),
  P("ref_url", "other", "Twitter referral url"),
  P("spm", "other", "Alibaba tracking"),
  P("__s", "other", "Drip subscriber id"),
  P("_openstat", "other", "Openstat"),
  P("pk_campaign", "other", "Matomo campaign"),
  P("pk_kwd", "other", "Matomo keyword"),
  P("piwik_campaign", "other", "Matomo campaign (legacy)"),
  P("piwik_kwd", "other", "Matomo keyword (legacy)"),
  P("wickedid", "other", "Wicked Reports id"),
  P("rb_clickid", "other", "Rebrandly click id"),
  P("irclickid", "other", "Impact click id"),
  P("ranMID", "other", "Rakuten merchant id"),
  P("ranEAID", "other", "Rakuten affiliate id"),
  P("ranSiteID", "other", "Rakuten site id"),
];

export function trackingInfo(name: string): TrackingParam | null {
  const lower = name.toLowerCase();
  for (const p of TRACKING_PARAMS) {
    const pn = p.name.toLowerCase();
    if (p.prefix ? lower.startsWith(pn) : lower === pn) return p;
  }
  return null;
}

export const isTracking = (name: string, vendors?: readonly Vendor[]): boolean => {
  const i = trackingInfo(name);
  return i !== null && (!vendors || vendors.includes(i.vendor));
};

// ------------------------------------------------------------------------------------------------- sensitive parameter names
export const SENSITIVE_NAMES: readonly { re: RegExp; label: string }[] = [
  { re: /^(pass(word|wd|phrase)?|pwd|secret|client_?secret)$/i, label: "password or secret" },
  { re: /^(api[_-]?key|apikey|key|access[_-]?key|private[_-]?key)$/i, label: "API or access key" },
  { re: /^(access[_-]?token|refresh[_-]?token|id[_-]?token|auth[_-]?token|token|bearer|jwt|authorization|auth)$/i, label: "token" },
  { re: /^(session(id)?|sid|phpsessid|jsessionid|sessid|csrf(token)?|xsrf)$/i, label: "session or CSRF" },
  {
    re: /^(sig|signature|x-amz-signature|x-amz-credential|x-amz-security-token|hmac|code|otp|pin|verification_?code|reset_?token)$/i,
    label: "signature, code or one-time value",
  },
  {
    re: /^(ssn|social|tax_?id|passport|national_?id|card|cc|creditcard|card_?number|cvv|cvc|iban|account_?number)$/i,
    label: "personal or financial identifier",
  },
  { re: /^(email|e-mail|phone|mobile|tel)$/i, label: "contact detail (personal data)" },
];

export function sensitiveLabel(name: string): string | null {
  for (const s of SENSITIVE_NAMES) if (s.re.test(name)) return s.label;
  return null;
}

/** Value shapes that look like credentials regardless of the parameter name. */
export const SECRET_VALUE_SHAPES: readonly { re: RegExp; label: string }[] = [
  { re: /^eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*$/, label: "JSON Web Token" },
  { re: /^(AKIA|ASIA)[A-Z0-9]{16}$/, label: "AWS access key id" },
  { re: /^gh[pousr]_[A-Za-z0-9]{30,}$/, label: "GitHub token" },
  { re: /^xox[baprs]-[A-Za-z0-9-]{10,}$/, label: "Slack token" },
  { re: /^sk_(live|test)_[A-Za-z0-9]{16,}$/, label: "Stripe secret key" },
  { re: /^AIza[0-9A-Za-z_-]{35}$/, label: "Google API key" },
  { re: /^[A-Fa-f0-9]{40,}$/, label: "long hexadecimal secret or hash" },
  { re: /^[A-Za-z0-9+/_-]{40,}={0,2}$/, label: "long random-looking string" },
];

export function luhn(digits: string): boolean {
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let n = digits.charCodeAt(i) - 48;
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

export const REDIRECT_PARAMS = [
  "redirect",
  "redirect_uri",
  "redirect_url",
  "redirecturl",
  "redir",
  "return",
  "return_url",
  "returnurl",
  "returnto",
  "return_to",
  "next",
  "url",
  "u",
  "target",
  "dest",
  "destination",
  "continue",
  "forward",
  "goto",
  "go",
  "link",
  "out",
  "to",
  "callback",
  "back",
  "backurl",
  "success_url",
  "failure_url",
  "image_url",
  "rurl",
  "checkout_url",
  "service",
] as const;
