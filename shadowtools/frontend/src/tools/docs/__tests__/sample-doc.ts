/* A complete ToolDoc used by the documentation tests. */
import type { ToolDoc } from "../types";

const t = (en: string, kh: string) => ({ en, kh });

export function sampleDoc(slug = "nginx-config-validator", over: Partial<ToolDoc> = {}): ToolDoc {
  return {
    slug,
    overview: t("Checks an nginx.conf.", "ពិនិត្យ nginx.conf។"),
    purpose: t("Finds mistakes before a reload.", "រកកំហុសមុនផ្ទុកឡើងវិញ។"),
    whenToUse: t("Before every deploy.", "មុនការដាក់ឲ្យប្រើគ្រប់ពេល។"),
    steps: [t("Paste the config.", "បិទភ្ជាប់ការកំណត់។"), t("Read the findings.", "អានលទ្ធផល។")],
    fields: [{ name: "nginxVersion", description: t("Target version.", "កំណែគោលដៅ។"), default: "1.26", allowed: ["1.24", "1.26"] }],
    examples: {
      basic: [{ title: t("Minimal server", "ម៉ាស៊ីនមេតូច"), code: "server {\n  listen 80;\n}", language: "nginx" }],
      advanced: [
        { title: t("With upstream", "មាន upstream"), code: "upstream app {\n  server 127.0.0.1:3000;\n}", language: "nginx", output: "ok" },
      ],
    },
    useCases: [t("CI gate.", "ច្រកនៅ CI។")],
    bestPractices: [t("Pin the version.", "ជ្រើសកំណែ។")],
    errors: [
      {
        problem: t("unknown directive", "ពាក្យបញ្ជាមិនស្គាល់"),
        cause: t("Missing module.", "ខ្វះម៉ូឌុល។"),
        fix: t("Enable the module.", "បើកម៉ូឌុល។"),
      },
    ],
    security: [t("Runs in the browser.", "ដំណើរការក្នុងកម្មវិធីរុករក។")],
    compatibility: [{ name: "http_v2", support: t("1.9.5+", "1.9.5+") }],
    verify: [{ label: t("Test the file", "សាកល្បងឯកសារ"), command: "nginx -t -c /etc/nginx/nginx.conf" }],
    links: [{ label: t("nginx docs", "ឯកសារ nginx"), url: "https://nginx.org/en/docs/" }],
    related: ["nginx-config-formatter"],
    ...over,
  };
}
