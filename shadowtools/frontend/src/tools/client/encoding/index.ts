/* Encoding & Decoding engine registry: every family merged into one slug -> EncTool table and one engine table. */
import type { ReportEngine } from "../shared/report";
import { khLabels } from "./core/kh-labels";
import type { EncTool } from "./core/spec";
import { ANALYSIS_TOOLS } from "./tools/analysis";
import { BASE_TOOLS } from "./tools/base";
import { COMPRESS_TOOLS } from "./tools/compress";
import { FILE_TOOLS } from "./tools/files";
import { HTML_TOOLS } from "./tools/html";
import { NUMBER_TOOLS } from "./tools/numbers";
import { PROTOCOL_TOOLS } from "./tools/protocol";
import { STRING_TOOLS } from "./tools/strings";
import { TEXT_ALT_TOOLS } from "./tools/text-alt";
import { UNICODE_TOOLS } from "./tools/unicode";
import { URL_TOOLS } from "./tools/url";
import { REFERENCE_TOOLS } from "./reference";

/** JWT, JWS and JWE tools live in the JWT Tools subcategory; Encoding only links to them. */
export const JWT_OWNED_SLUGS = [
  "jwt-encoder-decoder",
  "jwt-header-decoder",
  "jwt-payload-decoder",
  "jws-inspector",
  "jwe-structure-inspector",
] as const;

const ALL: Record<string, EncTool> = {
  ...BASE_TOOLS,
  ...URL_TOOLS,
  ...HTML_TOOLS,
  ...UNICODE_TOOLS,
  ...NUMBER_TOOLS,
  ...STRING_TOOLS,
  ...FILE_TOOLS,
  ...COMPRESS_TOOLS,
  ...PROTOCOL_TOOLS,
  ...TEXT_ALT_TOOLS,
  ...ANALYSIS_TOOLS,
  ...REFERENCE_TOOLS,
};
for (const slug of JWT_OWNED_SLUGS) delete ALL[slug];

const KH = /[\u1780-\u17ff]/;
/** Khmer display name for tools whose authored name is still Latin only (keeps the technical tokens, adds Khmer wording). */
function khmerName(name: string): string {
  if (KH.test(name)) return name;
  let m = /^(.+) String Escape \/ Unescape$/.exec(name);
  if (m) return `Escape / Unescape ខ្សែអក្សរ ${m[1]}`;
  m = /^(.+) Argument Escaper$/.exec(name);
  if (m) return `ឧបករណ៍ Escape អាគុយម៉ង់ ${m[1]}`;
  m = /^(.+) Escape \/ Unescape$/.exec(name);
  if (m) return `ឧបករណ៍ Escape / Unescape ${m[1]}`;
  m = /^(HTML) (Numeric|Named) Entity Encoder$/.exec(name);
  if (m) return `អ៊ិនកូដ ${m[1]} ${m[2]} Entity`;
  m = /^(UU|XX)Encoder \/ (UU|XX)Decoder$/.exec(name);
  if (m) return `អ៊ិនកូដ / ឌីកូដ ${m[1]}encode`;
  if (name === "Multipart Form Data Parser") return "ឧបករណ៍ញែក Multipart Form Data";
  return `${name} (ខ្មែរ)`;
}
for (const [slug, tool] of Object.entries(ALL)) {
  const run = tool.run;
  ALL[slug] = {
    ...tool,
    nameKh: khmerName(tool.nameKh),
    run: (input) => {
      const r = run(input);
      return r instanceof Promise ? r.then(khLabels) : khLabels(r);
    },
  };
}

export const ENCODING_TOOLS: Record<string, EncTool> = ALL;

export const ENCODING_ENGINES: Record<string, ReportEngine> = Object.fromEntries(
  Object.entries(ENCODING_TOOLS).map(([slug, spec]) => [slug, spec.run]),
);
