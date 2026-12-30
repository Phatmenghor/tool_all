/* Assembles the bilingual (EN + KH) ToolDoc of every API tool from engine data, group templates and captured outputs. */
import { API_TOOLS } from "@/tools/client/api";
import { optionDescription } from "@/tools/client/api/core/fields";
import type { ApiOption, ApiSample, ApiTool } from "@/tools/client/api/core/spec";
import { API_MANIFEST } from "@/tools/client/api/manifest";
import type { DocCodeLanguage, DocCompatibility, DocError, DocField, DocLink, DocText, ToolDoc } from "../types";
import expectedOutputs from "./expected-outputs.json";
import { GROUP_TEMPLATES } from "./templates";

const p = (en: string, kh: string): DocText => ({ en, kh });
const captured = expectedOutputs as unknown as Record<string, [string, string]>;

function docFields(tool: ApiTool): DocField[] {
  return tool.options.map((o: ApiOption) => {
    const d = optionDescription(o);
    if (!d) throw new Error(`Option "${o.name}" has no description`);
    return {
      name: o.name,
      description: p(`${d[0]}`, `${d[1]}`),
      ...(o.default !== undefined && o.default !== "" ? { default: String(o.default) } : {}),
      ...(o.options
        ? { allowed: o.options.map((x) => x.value) }
        : o.type === "boolean"
          ? { allowed: ["true", "false"] }
          : o.min !== undefined || o.max !== undefined
            ? { allowed: [`${o.min ?? ""}..${o.max ?? ""}`] }
            : {}),
    };
  });
}

/** Copyable example code of a sample: the raw input, or JSON when options take part. */
export function exampleCode(sample: ApiSample): string {
  const hasOptions = sample.options && Object.keys(sample.options).length > 0;
  if (!hasOptions) return sample.input || "{}";
  return JSON.stringify({ ...(sample.input !== undefined ? { input: sample.input } : {}), options: sample.options }, null, 2);
}

const KIND_SECURITY: Partial<Record<ApiTool["kind"], DocText>> = {
  network: p(
    "This tool sends a request from YOUR browser (fetch/WebSocket/EventSource) straight to the target; there is no Learning Mode relay. Targets on localhost or private networks are reachable only from your own machine. Use Dry run to review the request first.",
    "ឧបករណ៍នេះផ្ញើសំណើពីកម្មវិធីរុករករបស់អ្នកទៅគោលដៅដោយផ្ទាល់ (fetch/WebSocket/EventSource) គ្មាន relay របស់ Learning Mode ទេ។ គោលដៅលើ localhost ឬបណ្ដាញឯកជនអាចចូលបានតែពីម៉ាស៊ីនរបស់អ្នកប៉ុណ្ណោះ។ ប្រើ Dry run ដើម្បីពិនិត្យសំណើជាមុន។",
  ),
  inspector: p(
    "This is a local inspector or simulator: it runs in memory in your browser and does not host, receive or relay anything.",
    "នេះជាឧបករណ៍ត្រួតពិនិត្យ ឬក្លែងធ្វើក្នុងម៉ាស៊ីន៖ ដំណើរការក្នុងអង្គចងចាំនៃកម្មវិធីរុករក ហើយមិនបង្ហោះ ទទួល ឬបញ្ជូនបន្តអ្វីទេ។",
  ),
};

const NETWORK_ERROR: DocError = {
  problem: p("Failed to fetch / the browser blocked the response.", "Failed to fetch / កម្មវិធីរុករករារាំងការឆ្លើយតប។"),
  cause: p(
    "CORS (no Access-Control-Allow-Origin for this site), mixed content (https page, http target), DNS or a firewall.",
    "CORS (គ្មាន Access-Control-Allow-Origin សម្រាប់គេហទំព័រនេះ) mixed content (ទំព័រ https គោលដៅ http) DNS ឬ firewall។",
  ),
  fix: p(
    "Run the cURL command from the result in a terminal, or allow this origin on the server.",
    "ដំណើរការពាក្យបញ្ជា cURL ពីលទ្ធផលក្នុង terminal ឬអនុញ្ញាត origin នេះលើម៉ាស៊ីនមេ។",
  ),
};

function compat(group: string, kind: ApiTool["kind"]): DocCompatibility[] {
  const rows: DocCompatibility[] = [{ name: "Chrome, Edge, Firefox, Safari (current)", support: p("Supported", "គាំទ្រ") }];
  if (kind === "network")
    rows.push({
      name: "Cross-origin targets",
      support: p("Only when the server allows this origin (CORS)", "លុះត្រាតែម៉ាស៊ីនមេអនុញ្ញាត origin នេះ (CORS)"),
    });
  if (group === "openapi-and-swagger-tools") rows.push({ name: "OpenAPI 2.0 / 3.0.x / 3.1.x", support: p("Supported", "គាំទ្រ") });
  if (group === "websocket-and-real-time-api-tools" || group === "grpc-and-protocol-buffers")
    rows.push({
      name: "Raw TCP / native gRPC / native MQTT",
      support: p("Not possible in a browser (WebSocket, gRPC-Web only)", "មិនអាចធ្វើបានក្នុងកម្មវិធីរុករក (មានតែ WebSocket, gRPC-Web)"),
    });
  return rows;
}

function buildDoc(slug: string, groupSlug: string, tool: ApiTool): ToolDoc {
  const t = GROUP_TEMPLATES[groupSlug];
  if (!t) throw new Error(`No documentation template for group ${groupSlug}`);
  const [basic, advanced] = tool.samples;
  const out = captured[slug] ?? ["", ""];
  const lang = (s: ApiSample): DocCodeLanguage =>
    s.options && Object.keys(s.options).length > 0 ? "json" : (tool.ui?.inputLanguage as DocCodeLanguage) || "text";
  const errors: DocError[] = [
    ...(tool.errors ?? []).map((e) => ({
      problem: p(e.problem[0], e.problem[1]),
      cause: p(e.cause[0], e.cause[1]),
      fix: p(e.fix[0], e.fix[1]),
    })),
    { problem: t.errorProblem, cause: t.errorCause, fix: t.errorFix },
    ...(tool.kind === "network" ? [NETWORK_ERROR] : []),
  ];
  const security: DocText[] = [t.security, ...(KIND_SECURITY[tool.kind] ? [KIND_SECURITY[tool.kind]!] : [])];
  const links: DocLink[] = [...(tool.links ?? []).map((l) => ({ label: p(l.label[0], l.label[1]), url: l.url })), ...t.links];
  const related = [...new Set([...(tool.related ?? []), t.related])].filter(
    (r) => r !== slug && API_MANIFEST.some((m) => m[0] === r || r === t.related),
  );
  return {
    slug,
    overview: p(tool.desc[0], tool.desc[1]),
    purpose: t.purpose,
    whenToUse: p(tool.use[0], tool.use[1]),
    steps: [t.step],
    fields: docFields(tool),
    examples: {
      basic: [{ title: p("Basic example", "ឧទាហរណ៍មូលដ្ឋាន"), code: exampleCode(basic), language: lang(basic), output: out[0] }],
      advanced: [{ title: p("Advanced example", "ឧទាហរណ៍កម្រិតខ្ពស់"), code: exampleCode(advanced), language: lang(advanced), output: out[1] }],
    },
    useCases: [p(tool.use[0], tool.use[1])],
    bestPractices: [t.bestPractice, ...(tool.tips ?? []).map((x) => p(x[0], x[1]))],
    errors,
    security,
    compatibility: compat(groupSlug, tool.kind),
    verify: [
      tool.verify
        ? { label: p(tool.verify.label[0], tool.verify.label[1]), command: tool.verify.command, language: "bash" }
        : { label: t.verifyLabel, command: t.verifyCommand, language: "bash" },
    ],
    links,
    related,
    ...(tool.limits ? { limitations: [p(tool.limits[0], tool.limits[1])] } : {}),
  };
}

/** One complete doc per API tool owned by this family (tools owned by other families keep their own docs). */
export const API_DOCS: ToolDoc[] = API_MANIFEST.filter((r) => !r[4] && API_TOOLS[r[0]]).map((r) => buildDoc(r[0], r[2], API_TOOLS[r[0]]));
