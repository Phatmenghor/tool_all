const mediaUrl = new URL(process.env.NEXT_PUBLIC_MEDIA_URL ?? "http://localhost:8390");

/** Top-level slugs of the former catalogs: /tools/<slug> sent people there. */
const OLD_CATEGORY_SLUGS = [
  "pdf-tools",
  "image-tools",
  "developer-tools",
  "video-tools",
  "audio-tools",
  "text-tools",
  "document-office-tools",
  "file-archive-tools",
  "data-csv-tools",
  "qr-barcode-tools",
  "calculator-tools",
  "unit-conversion-tools",
  "date-time-tools",
  "color-tools",
  "security-privacy-tools",
  "json-tools",
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  // the dev server would otherwise write AGENTS.md files; project rules live in the repository root
  agentRules: false,
  devIndicators: false,
  experimental: { agentUpgrade: false },
  turbopack: { resolveAlias: { "@aws-sdk/client-s3": "./src/lib/empty-module.ts" } },
  trailingSlash: false,
  poweredByHeader: false,
  allowedDevOrigins: ["127.0.0.1", "localhost"],

  // Images come from Resource Storage (NEXT_PUBLIC_MEDIA_URL); no CSP is set here, so this is the only allow-list.
  images: {
    remotePatterns: [
      {
        protocol: mediaUrl.protocol.replace(":", ""),
        hostname: mediaUrl.hostname,
        port: mediaUrl.port,
        pathname: "/media/**",
      },
    ],
  },

  /* Old "catalog" URLs live on as permanent (308) redirects. Old top-level slugs such as /categories/json-tools are resolved to
   * their new path by the page itself (backend redirect table); old tool URLs /<tool-slug> are unchanged. */
  async redirects() {
    return [
      { source: "/catalogs", destination: "/categories", permanent: true },
      { source: "/catalogs/:slug", destination: "/categories/:slug", permanent: true },
      { source: `/tools/:oldCategory(${OLD_CATEGORY_SLUGS.join("|")})`, destination: "/categories/:oldCategory", permanent: true },
      { source: "/tools/:oldCategory/:tool", destination: "/:tool", permanent: true },
      { source: "/admin/catalogs", destination: "/admin/categories", permanent: true },
    ];
  },

  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
      // Short links forward to other sites: send no Referer at all, so the destination does not learn where the link was shared.
      {
        source: "/s/:code*",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
    ];
  },
};

export default nextConfig;
