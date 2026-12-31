/* Automatic detection, layered decoding and encoding-chain tools. */
import { LIMITS, toHex, utf8, utf8Strict } from "../core/bytes";
import { fail, pick, type Pair } from "../core/errors";
import { num, sel, str, textTool, type EncTool } from "../core/spec";
import {
  detectEncodings,
  magicOf,
  parseChain,
  payloadKind,
  peel,
  previewBytes,
  printableRatio,
  round,
  STEPS,
  STEP_NAMES,
} from "./analysis-lib";
import { encodeBase } from "../core/base-codecs";

const D = (en: string, kh: string): Pair => [en, kh];
const minConfOpt = (def: number) => ({
  ...num("minConfidence", def, 0, 1),
  desc: D("Lowest confidence (0-1) a guess needs to be listed or applied.", "កម្រិតទំនុកចិត្ត (0-1) ទាបបំផុតដែលការទស្សន៍ទាយត្រូវមាន។"),
});
const depthOpt = { ...num("maxDepth", 8, 1, 20), desc: D("Maximum number of layers to peel.", "ចំនួនស្រទាប់ច្រើនបំផុតដែលត្រូវបកចេញ។") };
const outFmtOpt = {
  ...sel("outputFormat", ["auto", "text", "hex", "base64"], "auto"),
  desc: D(
    "How the final bytes are shown: auto picks text when it is valid UTF-8, else Base64.",
    "របៀបបង្ហាញបៃចុងក្រោយ៖ auto ជ្រើសអត្ថបទបើជា UTF-8 ត្រឹមត្រូវ បើមិនដូច្នោះ Base64។",
  ),
};
const chainOpt = (def: string) => ({
  ...str("chain", def),
  desc: D(
    `Steps in order, separated by commas, spaces or new lines. Supported: ${STEP_NAMES.join(", ")}.`,
    `ជំហានតាមលំដាប់ បំបែកដោយក្បៀស ចន្លោះ ឬបន្ទាត់ថ្មី។ ដែលគាំទ្រ៖ ${STEP_NAMES.join(", ")}។`,
  ),
});

/** Final bytes in the chosen display format. */
export function showBytes(b: Uint8Array, fmt: string): { text: string; format: string } {
  if (fmt === "hex") return { text: toHex(b, " "), format: "hex" };
  if (fmt === "base64") return { text: encodeBase("base64", b), format: "base64" };
  try {
    const t = utf8Strict(b);
    if (fmt === "text" || printableRatio(t) >= 0.95) return { text: t, format: "text" };
  } catch {
    if (fmt === "text")
      fail("NOT_UTF8", ["The result is not valid UTF-8 text; choose hex or base64.", "លទ្ធផលមិនមែនជាអត្ថបទ UTF-8 ទេ សូមជ្រើស hex ឬ base64។"]);
  }
  return { text: encodeBase("base64", b), format: "base64" };
}

const cap = (s: string, n = 100_000): string => (s.length > n ? `${s.slice(0, n)}…` : s);

export const detectTools: Record<string, EncTool> = {
  "automatic-encoding-detector": textTool(
    {
      nameKh: "ឧបករណ៍រកឃើញការអ៊ិនកូដដោយស្វ័យប្រវត្តិ",
      desc: D(
        "Ranks which encodings a string is probably in (Base16 to Base91, percent, HTML entities, \\u escapes, hex, binary, Quoted-Printable, uuencode, JWT, data URI) with a confidence and the reason for each guess.",
        "ចាត់ចំណាត់ថ្នាក់ការអ៊ិនកូដដែលខ្សែអក្សរទំនងជាប្រើ (Base16 ដល់ Base91, percent, HTML entity, \\u escape, hex, binary, Quoted-Printable, uuencode, JWT, data URI) ជាមួយទំនុកចិត្ត និងមូលហេតុ។",
      ),
      use: D(
        "Use it when you meet an unknown blob and want a ranked guess. To actually peel the layers use the Automatic Encoding Decoder; to confirm one format use a validator.",
        "ប្រើពេលជួបទិន្នន័យមិនស្គាល់ ហើយចង់បានការទស្សន៍ទាយតាមលំដាប់។ ដើម្បីបកស្រទាប់ពិតប្រាកដ សូមប្រើឧបករណ៍ឌីកូដស្វ័យប្រវត្តិ ហើយដើម្បីបញ្ជាក់ទម្រង់មួយ សូមប្រើ validator។",
      ),
      options: [minConfOpt(0.1), { ...num("maxResults", 8, 1, 20), desc: D("How many candidates to list.", "ចំនួនបេក្ខជនដែលត្រូវបង្ហាញ។") }],
      samples: [
        { input: "SGVsbG8sIFdvcmxkIQ==" },
        { input: "48 65 6c 6c 6f 20 57 6f 72 6c 64", options: { minConfidence: 0.3, maxResults: 3 } },
      ],
      limits: D(
        "Detection is heuristic: short or random-looking strings are ambiguous (a hex string is also valid Base64). Treat confidence as a ranking, not a proof.",
        "ការរកឃើញជា heuristic៖ ខ្សែខ្លី ឬមើលទៅចៃដន្យមានភាពស្រពិចស្រពិល (ខ្សែ hex ក៏ជា Base64 ត្រឹមត្រូវដែរ)។ ទំនុកចិត្តគឺជាការតម្រៀប មិនមែនភស្តុតាងទេ។",
      ),
      ui: { outputLanguage: "json" },
    },
    (text, o) => {
      const min = o.num("minConfidence", 0.1, 0, 1);
      const max = o.int("maxResults", 8, 1, 20);
      const list = detectEncodings(text)
        .filter((c) => c.confidence >= min)
        .slice(0, max);
      return {
        inputLength: text.length,
        bestGuess: list[0]?.id ?? "none",
        bestConfidence: list[0]?.confidence ?? 0,
        note: list.length
          ? pick(D("Confidence is a ranking, not a proof.", "ទំនុកចិត្តគឺជាការតម្រៀប មិនមែនភស្តុតាងទេ។"))
          : pick(D("No known encoding matched: the text is probably plain.", "គ្មានការអ៊ិនកូដស្គាល់ត្រូវគ្នាទេ៖ អត្ថបទទំនងជាធម្មតា។")),
        candidates: list.map((c, i) => ({
          rank: i + 1,
          encoding: c.id,
          confidence: c.confidence,
          reason: pick(c.reason),
          decodedBytes: c.bytes?.length ?? null,
          decodedKind: c.bytes ? payloadKind(c.bytes) : null,
          preview: c.bytes ? previewBytes(c.bytes, 80) : null,
        })),
      };
    },
  ),

  "automatic-encoding-decoder": textTool(
    {
      nameKh: "ឧបករណ៍ឌីកូដការអ៊ិនកូដដោយស្វ័យប្រវត្តិ",
      desc: D(
        "Peels encoding layers automatically (for example percent, then Base64, then gzip) up to a depth limit and shows every intermediate result.",
        "បកស្រទាប់ការអ៊ិនកូដដោយស្វ័យប្រវត្តិ (ឧទាហរណ៍ percent បន្ទាប់មក Base64 បន្ទាប់មក gzip) រហូតដល់ដែនកំណត់ជម្រៅ ហើយបង្ហាញលទ្ធផលកម្រិតកណ្ដាលទាំងអស់។",
      ),
      use: D(
        "Use it to get the final payload out of a multi-layer string in one click. For a fixed, known order of steps use the Encoding Chain Decoder; for a size report per layer use the Layer Analyzer.",
        "ប្រើដើម្បីទាញយក payload ចុងក្រោយពីខ្សែច្រើនស្រទាប់ក្នុងមួយចុច។ បើដឹងលំដាប់ជំហានច្បាស់លាស់ សូមប្រើឧបករណ៍ឌីកូដខ្សែចង្កោម ហើយចង់បានរបាយការណ៍ទំហំតាមស្រទាប់ សូមប្រើអ្នកវិភាគស្រទាប់។",
      ),
      options: [depthOpt, minConfOpt(0.5)],
      samples: [{ input: "SGVsbG8sIFdvcmxkIQ==" }, { input: "U0dWc2JHOHNJRmR2Y214a0lRPT0=", options: { maxDepth: 2, minConfidence: 0.6 } }],
      limits: D(
        "Decoding only: nothing is executed or fetched. Stops at binary data, depth limit, or the 32 MiB / 1000x decompression guard. Layers are picked by heuristic, so check each step.",
        "ឌីកូដតែប៉ុណ្ណោះ៖ គ្មានអ្វីត្រូវបានប្រតិបត្តិ ឬទាញយកទេ។ ឈប់នៅទិន្នន័យ binary ដែនកំណត់ជម្រៅ ឬការការពារបង្ហាប់ ៣២ MiB / ១០០០ដង។ ស្រទាប់ត្រូវបានជ្រើសដោយ heuristic ដូច្នេះត្រួតពិនិត្យជំហាននីមួយៗ។",
      ),
      ui: { outputLanguage: "json" },
    },
    (text, o) => {
      const r = peel(text, o.int("maxDepth", 8, 1, 20), o.num("minConfidence", 0.5, 0, 1));
      const fin = r.finalText ?? previewBytes(r.finalBytes, 400);
      return {
        layerCount: r.layers.length,
        finalKind: payloadKind(r.finalBytes),
        finalBytes: r.finalBytes.length,
        stoppedBecause: pick(r.stopReason),
        finalText: cap(fin),
        layers: r.layers,
      };
    },
  ),

  "multiple-encoding-layer-analyzer": textTool(
    {
      nameKh: "ឧបករណ៍វិភាគស្រទាប់អ៊ិនកូដច្រើន",
      desc: D(
        "Reports the stack of encoding layers in a string, the size at every layer and what the final payload is (text, JSON, gzip, image magic ...).",
        "រាយការណ៍ជង់ស្រទាប់ការអ៊ិនកូដក្នុងខ្សែអក្សរ ទំហំនៅគ្រប់ស្រទាប់ និងប្រភេទ payload ចុងក្រោយ (អត្ថបទ JSON gzip រូបភាព ...)។",
      ),
      use: D(
        "Use it when you care about the structure (which layers, how big, what is inside), not the decoded text. The Automatic Encoding Decoder is the one that shows the decoded content.",
        "ប្រើពេលអ្នកចង់ដឹងរចនាសម្ព័ន្ធ (ស្រទាប់អ្វី ធំប៉ុនណា ខាងក្នុងមានអ្វី) មិនមែនអត្ថបទដែលឌីកូដរួច។ ឧបករណ៍ឌីកូដស្វ័យប្រវត្តិបង្ហាញខ្លឹមសារឌីកូដ។",
      ),
      options: [depthOpt, minConfOpt(0.5)],
      samples: [
        { input: "SGVsbG8sIFdvcmxkIQ==" },
        { input: "H4sIAAAAAAAAA/NIzcnJ11EIzy/KSVEEANDDSuwNAAAA", options: { maxDepth: 3, minConfidence: 0.4 } },
      ],
      limits: D(
        "Same heuristics and safety caps as the Automatic Encoding Decoder; it never shows more than a short preview of each layer.",
        "heuristic និងដែនកំណត់សុវត្ថិភាពដូចឧបករណ៍ឌីកូដស្វ័យប្រវត្តិ។ វាបង្ហាញត្រឹមការមើលជាមុនខ្លីៗនៃស្រទាប់នីមួយៗ។",
      ),
      ui: { outputLanguage: "json" },
    },
    (text, o) => {
      const r = peel(text, o.int("maxDepth", 8, 1, 20), o.num("minConfidence", 0.5, 0, 1));
      const stack = r.layers.map((l) => l.encoding);
      return {
        layerCount: r.layers.length,
        stack: stack.length ? stack.join(" > ") : "none",
        originalChars: text.length,
        finalBytes: r.finalBytes.length,
        sizeRatio: round(r.finalBytes.length / Math.max(1, utf8(text).length)),
        finalKind: payloadKind(r.finalBytes),
        finalMagic: magicOf(r.finalBytes) ?? "none",
        stoppedBecause: pick(r.stopReason),
        layers: r.layers.map((l) => ({
          layer: l.layer,
          encoding: l.encoding,
          confidence: l.confidence,
          inputBytes: l.inputSize,
          outputBytes: l.outputBytes,
          kind: l.kind,
        })),
      };
    },
  ),

  "encoding-chain-builder": textTool(
    {
      nameKh: "ឧបករណ៍បង្កើតខ្សែចង្កោមអ៊ិនកូដ",
      desc: D(
        "Applies an ordered list of encoding, compression and text steps (for example utf8, gzip, base64, percent) to the input and reports every step.",
        "អនុវត្តបញ្ជីជំហានអ៊ិនកូដ បង្ហាប់ និងអត្ថបទតាមលំដាប់ (ឧទាហរណ៍ utf8, gzip, base64, percent) លើទិន្នន័យ ហើយរាយការណ៍គ្រប់ជំហាន។",
      ),
      use: D(
        "Use it to build a specific multi-step encoding by hand. The Encoding Chain Decoder reverses the same notation.",
        "ប្រើដើម្បីបង្កើតការអ៊ិនកូដច្រើនជំហានតាមការកំណត់ដោយខ្លួនឯង។ ឧបករណ៍ឌីកូដខ្សែចង្កោមបញ្ច្រាសសញ្ញាណដូចគ្នា។",
      ),
      options: [chainOpt("utf8,base64"), outFmtOpt],
      samples: [
        { input: "Hello, World!" },
        { input: "Hello, World!", options: { chain: "utf8,gzip,base64,percent", outputFormat: "text" } },
      ],
      limits: D(
        "Text steps (percent, html-entities, unicode-escape, rot13, reverse, utf16le) need the data so far to be valid UTF-8. Input and output are capped at 8 / 32 MiB.",
        "ជំហានអត្ថបទ (percent, html-entities, unicode-escape, rot13, reverse, utf16le) ត្រូវការទិន្នន័យដែលមាន UTF-8 ត្រឹមត្រូវ។ ទិន្នន័យចូល/ចេញកំណត់ត្រឹម ៨ / ៣២ MiB។",
      ),
      ui: { outputLanguage: "json" },
    },
    (text, o) => {
      const steps = parseChain(o.str("chain", "utf8,base64") ?? "");
      if (!steps.length) fail("EMPTY_CHAIN", ["Enter at least one step.", "សូមបញ្ចូលយ៉ាងហោចណាស់មួយជំហាន។"]);
      let cur = utf8(text);
      const rows = steps.map((s, i) => {
        const before = cur.length;
        cur = STEPS[s].enc(cur);
        if (cur.length > LIMITS.outputBytes)
          fail("OUTPUT_TOO_LARGE", ["The result of step {n} is larger than the safe limit.", "លទ្ធផលនៃជំហានទី {n} ធំជាងដែនកំណត់សុវត្ថិភាព។"], {
            n: i + 1,
          });
        return { step: i + 1, name: s, inputBytes: before, outputBytes: cur.length, preview: previewBytes(cur, 80) };
      });
      const shown = showBytes(cur, o.choice("outputFormat", ["auto", "text", "hex", "base64"], "auto"));
      return { output: cap(shown.text), outputFormat: shown.format, inputBytes: utf8(text).length, outputBytes: cur.length, steps: rows };
    },
  ),

  "encoding-chain-decoder": textTool(
    {
      nameKh: "ឧបករណ៍ឌីកូដខ្សែចង្កោមអ៊ិនកូដ",
      desc: D(
        "Reverses an encoding chain written in the builder notation (the last step is undone first), or auto-detects the layers when the chain is left empty.",
        "បញ្ច្រាសខ្សែចង្កោមអ៊ិនកូដដែលសរសេរតាមសញ្ញាណរបស់ឧបករណ៍បង្កើត (ជំហានចុងក្រោយត្រូវបានមិនធ្វើមុន) ឬរកស្រទាប់ដោយស្វ័យប្រវត្តិបើទុកខ្សែទទេ។",
      ),
      use: D(
        "Use it when you know the exact steps that produced a string. Leave the chain empty to let it guess, or use the Automatic Encoding Decoder for a guided peel with confidence.",
        "ប្រើពេលដឹងជំហានពិតប្រាកដដែលបង្កើតខ្សែអក្សរ។ ទុកខ្សែទទេដើម្បីឲ្យវាទាយ ឬប្រើឧបករណ៍ឌីកូដស្វ័យប្រវត្តិដើម្បីបកដោយមានទំនុកចិត្ត។",
      ),
      options: [chainOpt("base64"), outFmtOpt, depthOpt],
      samples: [{ input: "SGVsbG8sIFdvcmxkIQ==" }, { input: "SGVsbG8%3D", options: { chain: "base64,percent", outputFormat: "text" } }],
      limits: D(
        "A wrong chain fails with the step that could not be decoded. Auto mode uses the same heuristics as the Automatic Encoding Decoder.",
        "ខ្សែខុសនឹងបរាជ័យជាមួយជំហានដែលមិនអាចឌីកូដបាន។ របៀបស្វ័យប្រវត្តិប្រើ heuristic ដូចឧបករណ៍ឌីកូដស្វ័យប្រវត្តិ។",
      ),
      ui: { outputLanguage: "json" },
    },
    (text, o) => {
      const spec = (o.str("chain", "") ?? "").trim();
      const fmt = o.choice("outputFormat", ["auto", "text", "hex", "base64"], "auto");
      if (!spec) {
        const r = peel(text, o.int("maxDepth", 8, 1, 20), 0.5);
        const shown = showBytes(r.finalBytes, fmt);
        return {
          mode: "auto",
          output: cap(shown.text),
          outputFormat: shown.format,
          outputBytes: r.finalBytes.length,
          steps: r.layers.map((l) => ({ step: l.layer, name: l.encoding, inputBytes: l.inputSize, outputBytes: l.outputBytes })),
        };
      }
      const steps = parseChain(spec);
      let cur = utf8(text);
      const rows: { step: number; name: string; inputBytes: number; outputBytes: number; preview: string }[] = [];
      for (let i = steps.length - 1; i >= 0; i--) {
        const before = cur.length;
        try {
          cur = STEPS[steps[i]].dec(cur);
        } catch (e) {
          const why = e instanceof Error ? e.message : String(e);
          fail("CHAIN_STEP_FAILED", ["Step {n} ({name}) could not be decoded: {why}", "មិនអាចឌីកូដជំហានទី {n} ({name}) បានទេ៖ {why}"], {
            n: i + 1,
            name: steps[i],
            why,
          });
        }
        if (cur.length > LIMITS.outputBytes)
          fail("OUTPUT_TOO_LARGE", ["The result of step {n} is larger than the safe limit.", "លទ្ធផលនៃជំហានទី {n} ធំជាងដែនកំណត់សុវត្ថិភាព។"], {
            n: i + 1,
          });
        rows.push({ step: i + 1, name: steps[i], inputBytes: before, outputBytes: cur.length, preview: previewBytes(cur, 80) });
      }
      const shown = showBytes(cur, fmt);
      return { mode: "chain", output: cap(shown.text), outputFormat: shown.format, outputBytes: cur.length, steps: rows };
    },
  ),
};
