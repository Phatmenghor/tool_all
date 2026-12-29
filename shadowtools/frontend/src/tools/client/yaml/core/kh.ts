/* Khmer explanations for the fixed rule ids, alias-issue kinds and tag ecosystems of the YAML security tools.
   Applied once to a tool result (see `withKhmerMessages`); English results are returned untouched. */
import { FileOut, TextOut, type EngineResult, type ReportEngine } from "../../shared/report";

const RULES: Record<string, string> = {
  "secret-key": "តម្លៃនៃគន្លឹះដែលមើលទៅដូចជាអាថ៌កំបាំង (ពាក្យសម្ងាត់ ឬ token)។",
  "secret-in-key": "ឈ្មោះគន្លឹះមានអាថ៌កំបាំងស្រដៀងនឹង token ឬ credential។",
  "secret-in-comment": "មតិយោបល់មានអាថ៌កំបាំងស្រដៀងនឹង token ឬ credential។",
  "secret-pattern": "តម្លៃត្រូវនឹងទម្រង់អាថ៌កំបាំងដែលស្គាល់ (token, private key ឬ URL ដែលមាន credential)។",
  "high-entropy": "តម្លៃមានភាពចៃដន្យខ្ពស់ ហើយអាចជាអាថ៌កំបាំង។",
  "privileged-or-debug": "បើកមុខងារដែលមានសិទ្ធិខ្ពស់ ឬ debug។ សូមបិទវាក្នុងផលិតកម្ម។",
  "disabled-protection": "ការការពារសុវត្ថិភាព (TLS ឬ non-root) ត្រូវបានបិទ។",
  "root-user": "ដំណើរការជា root (user 0)។ សូមប្រើអ្នកប្រើដែលគ្មានសិទ្ធិខ្ពស់។",
  "host-filesystem": "ភ្ជាប់ប្រព័ន្ធឯកសាររបស់ host ដោយផ្ទាល់ (hostPath)។",
  "unpinned-image": "image មិនបានកំណត់កំណែ ឬ digest ជាក់លាក់ (ប្រើ :latest ឬគ្មាន tag)។",
};
const ALIAS: Record<string, string> = {
  unresolved: "alias យោងទៅ anchor ដែលមិនទាន់បានកំណត់។",
  cycle: "alias យោងត្រឡប់មកខ្លួនវាវិញ (រង្វិលជុំ)។",
  budget: "ការពង្រីក alias លើសកម្រិតដែលអនុញ្ញាត។",
};

const isKm = () => typeof document !== "undefined" && document.documentElement.lang === "km";

function describe(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(describe);
  if (value === null || typeof value !== "object") return value;
  const o = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) out[k] = describe(v);
  if (typeof o.rule === "string" && RULES[o.rule]) out.message = RULES[o.rule];
  else if (typeof o.kind === "string" && typeof o.anchor === "string" && ALIAS[o.kind]) out.message = ALIAS[o.kind];
  else if (typeof o.tag === "string" && typeof o.ecosystem === "string")
    out.message = "tag ដែលអាចបង្កើតវត្ថុតាមអំពើចិត្តក្នុង parser មួយចំនួន។ កុំផ្ទុកវាពីប្រភពដែលមិនទុកចិត្ត។";
  return out;
}

/** Adds a Khmer `message` next to every rule, alias issue and tag finding when the page is Khmer. */
export function withKhmerMessages(run: ReportEngine): ReportEngine {
  return (input) => {
    const result = run(input);
    if (!isKm()) return result;
    const apply = (r: EngineResult) => (r instanceof TextOut || r instanceof FileOut ? r : (describe(r) as EngineResult));
    return result instanceof Promise ? result.then(apply) : apply(result);
  };
}
