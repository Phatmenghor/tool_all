import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const en = JSON.parse(readFileSync(resolve("src/i18n/messages/en.json"), "utf8"));
const kh = JSON.parse(readFileSync(resolve("src/i18n/messages/kh.json"), "utf8"));

function flatten(obj, prefix = "") {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      Object.assign(out, flatten(v, key));
    } else {
      out[key] = v;
    }
  }
  return out;
}

const enFlat = flatten(en);
const khFlat = flatten(kh);
const enKeys = new Set(Object.keys(enFlat));
const khKeys = new Set(Object.keys(khFlat));

let errors = 0;

for (const k of enKeys) {
  if (!khKeys.has(k)) {
    console.error(`Missing in kh.json: ${k}`);
    errors++;
  }
}
for (const k of khKeys) {
  if (!enKeys.has(k)) {
    console.error(`Extra key in kh.json: ${k}`);
    errors++;
  }
}
for (const [k, v] of Object.entries(enFlat)) {
  if (typeof v !== "string" || v.trim() === "") {
    console.error(`Empty value in en.json: ${k}`);
    errors++;
  }
}
for (const [k, v] of Object.entries(khFlat)) {
  if (typeof v !== "string" || v.trim() === "") {
    console.error(`Empty value in kh.json: ${k}`);
    errors++;
  }
}
for (const k of enKeys) {
  if (!khKeys.has(k)) continue;
  const enVars = [...String(enFlat[k]).matchAll(/\{\{(\w+)\}\}/g)]
    .map((m) => m[1])
    .sort()
    .join(",");
  const khVars = [...String(khFlat[k]).matchAll(/\{\{(\w+)\}\}/g)]
    .map((m) => m[1])
    .sort()
    .join(",");
  if (enVars !== khVars) {
    console.error(`Placeholder mismatch for ${k}: en=[${enVars}] kh=[${khVars}]`);
    errors++;
  }
}

if (errors > 0) {
  console.error(`i18n check failed with ${errors} issue(s).`);
  process.exit(1);
}

console.log(`i18n check passed: ${enKeys.size} keys verified across en.json and kh.json.`);
