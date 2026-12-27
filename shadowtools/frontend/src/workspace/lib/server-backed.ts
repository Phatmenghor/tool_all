/* Tools whose run sends the pasted address or code to our server (short links, RDAP, website scanners). The workspace badge says so instead of "On your device".
   URL list = the server modes of docs/url-tools-manifest.json. The Nginx list = the diagnostic tools that can call the scanner (some only read pasted evidence, so their badge says "can use"). */
export const SERVER_BACKED_SLUGS = new Set<string>([
  "url-reachability-checker",
  "url-availability-checker",
  "broken-link-checker",
  "url-shortener",
  "custom-short-url-generator",
  "bulk-url-shortener",
  "temporary-short-url-generator",
  "expiring-short-url-generator",
  "password-protected-short-url-generator",
  "short-url-alias-validator",
  "short-url-expander",
  "short-url-destination-inspector",
  "short-url-redirect-analyzer",
  "short-url-management",
  "short-url-click-analytics",
  "short-url-expiration-checker",
  "url-redirect-checker",
  "url-redirect-chain-analyzer",
  "url-redirect-loop-detector",
  "url-final-destination-checker",
  "http-status-code-checker",
  "http-response-header-checker",
  "http-to-https-redirect-checker",
  "www-redirect-checker",
  "non-www-redirect-checker",
  "permanent-redirect-checker",
  "temporary-redirect-checker",
  "url-response-time-checker",
  "url-response-size-checker",
  "url-content-type-checker",
  "url-cors-header-checker",
  "url-tls-configuration-checker",
  "url-mixed-content-checker",
  "canonical-url-checker",
  "broken-internal-link-checker",
  "broken-external-link-checker",
  "bulk-url-availability-checker",
  "bulk-url-redirect-checker",
  "bulk-url-status-code-checker",
  "domain-dns-lookup",
  "domain-ip-lookup",
  "reverse-dns-lookup",
  "domain-rdap-lookup",
  "domain-whois-lookup",
  "domain-registration-information-checker",
  "domain-expiration-checker",
  "domain-availability-checker",
]);
export const MAY_USE_SERVER_SLUGS = new Set<string>([
  "nginx-website-availability-checker",
  "nginx-http-header-checker",
  "nginx-http-response-checker",
  "nginx-http-redirect-checker",
  "nginx-http-protocol-checker",
  "nginx-tls-protocol-checker",
  "nginx-ssl-chain-checker",
  "nginx-dns-lookup",
  "nginx-version-checker",
  "nginx-mime-type-checker",
  "nginx-compression-checker",
  "nginx-cache-header-checker",
  "nginx-cors-header-tester",
  "nginx-localhost-header-analyzer",
  "nginx-error-troubleshooter",
]);

export type DataPlace = "device" | "server" | "maybe";

/** Where the data of a tool goes: only the device, our server, or the server when the user asks for a live check. */
export function dataPlace(slug: string): DataPlace {
  if (SERVER_BACKED_SLUGS.has(slug)) return "server";
  if (MAY_USE_SERVER_SLUGS.has(slug)) return "maybe";
  return "device";
}
