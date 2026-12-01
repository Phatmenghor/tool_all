import type { ClientTool } from "@/tools/types";

function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      out[key] = sortKeysDeep((value as Record<string, unknown>)[key]);
    }
    return out;
  }
  return value;
}

function measureDepth(value: unknown, depth = 0): number {
  if (Array.isArray(value)) {
    if (value.length === 0) return depth + 1;
    return Math.max(...value.map((item) => measureDepth(item, depth + 1)));
  }
  if (value !== null && typeof value === "object") {
    const vals = Object.values(value as Record<string, unknown>);
    if (vals.length === 0) return depth + 1;
    return Math.max(...vals.map((v) => measureDepth(v, depth + 1)));
  }
  return depth;
}

function countKeys(value: unknown): number {
  if (Array.isArray(value)) return value.reduce((sum, v) => sum + countKeys(v), 0);
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>);
    return entries.length + entries.reduce((sum, [, v]) => sum + countKeys(v), 0);
  }
  return 0;
}

const jsonFormatter: ClientTool = {
  engineCode: "json-formatter",
  liveRun: true,
  inputLabel: "JSON Input",
  outputLabel: "Formatted JSON",
  inputPlaceholder: 'Paste raw JSON here, e.g. {"name":"ShadowTools","free":true}',
  downloadFilename: "formatted.json",
  examples: [
    {
      label: "User Profile",
      text: '{"user":{"id":42,"name":"Sokha","roles":["admin","editor"],"active":true},"meta":{"version":"1.0"}}',
      options: { indent: "2", sortKeys: false },
    },
    {
      label: "Minify Config",
      text: '{\n  "z": 1,\n  "a": [true, false, null],\n  "m": "hello"\n}',
      options: { indent: "minify", sortKeys: true },
    },
  ],
  run({ text, options }) {
    const raw = text.trim();
    if (!raw) return { text: "", stats: [] };
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Invalid JSON";
      throw new Error(`Invalid JSON: ${msg}`);
    }
    const normalized = options.sortKeys ? sortKeysDeep(parsed) : parsed;
    const indentMode = String(options.indent ?? "2");
    const space = indentMode === "minify" ? undefined : indentMode === "tab" ? "\t" : Number(indentMode) || 2;
    const formatted = JSON.stringify(normalized, null, space);
    const bytes = new TextEncoder().encode(formatted).length;
    return {
      text: formatted,
      stats: [
        { label: "Status", value: "Valid JSON" },
        { label: "Keys", value: countKeys(normalized) },
        { label: "Depth", value: measureDepth(normalized) },
        { label: "Size", value: `${bytes} B` },
      ],
    };
  },
};

export default jsonFormatter;
