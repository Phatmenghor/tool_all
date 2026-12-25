/* Splits the dumps of verify-generated-code.mjs into one real source file per language, ready for compilers.
 * Usage: node scripts/split-generated-code.mjs <dumpDir> <outDir>  -> <outDir>/<lang>/<family>__<slug>.<sample>/<file>
 * Multi-file outputs carry "// File: x", "----- file: x -----" or "// ===== x =====" headers; unheaded outputs take the language of the slug. */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

const [dumpDir, outDir] = process.argv.slice(2);
if (!dumpDir || !outDir) throw new Error("usage: split-generated-code.mjs <dumpDir> <outDir>");
const EXT = { cs: "csharp", kt: "kotlin", go: "go", php: "php", rs: "rust", ps1: "powershell", java: "java" };
const SLUG = [
  [/powershell/, "ps1"],
  [/csharp|asp-net-core|dotnet/, "cs"],
  [/kotlin/, "kt"],
  [/(^|-)go(-|$)/, "go"],
  [/php|laravel/, "php"],
  [/rust/, "rs"],
  [/java(?!script)|spring|junit|rest-assured|mockmvc|feign|hibernate|jpa/, "java"],
];
const HEADERS = [/^\/\/ File: (\S+)\s*$/, /^----- [Ff]ile: (.+?) -----\s*$/, /^(?:\/\/|#) ===== (\S+)(?: \(.*\))? =====\s*$/];
let files = 0;
for (const family of readdirSync(dumpDir)) {
  for (const f of readdirSync(join(dumpDir, family))) {
    const m = f.match(/^(.+)\.(\d)\.txt$/);
    if (!m) continue;
    const [, slug, sample] = m;
    const defaultExt = SLUG.find(([re]) => re.test(slug))?.[1];
    const text = readFileSync(join(dumpDir, family, f), "utf8");
    const parts = [];
    let cur = { name: null, lines: [] };
    for (const line of text.split("\n")) {
      const h = HEADERS.map((re) => line.match(re)).find(Boolean);
      if (h) {
        parts.push(cur);
        cur = { name: h[1], lines: [] };
      } else cur.lines.push(line);
    }
    parts.push(cur);
    for (const p of parts) {
      const body = p.lines.join("\n");
      if (!body.trim()) continue;
      const publicType =
        !p.name && defaultExt === "java"
          ? body.match(/\bpublic\s+(?:(?:final|abstract|sealed)\s+)*(?:class|interface|record|enum)\s+(\w+)/)?.[1]
          : undefined;
      const name = p.name
        ? basename(p.name).replace(/[^\w.\-]/g, "_")
        : publicType
          ? `${publicType}.java`
          : defaultExt
            ? `main.${defaultExt}`
            : null;
      const ext = name?.split(".").pop();
      const lang = ext && EXT[ext];
      if (!lang) continue;
      if (!p.name && lang === "java" && !/\b(class|interface|record|enum)\s+\w+/.test(body)) continue; // unheaded Spring/JPA output that is YAML or properties
      const dir = join(outDir, lang, `${family}__${slug}.${sample}`);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, name), body.endsWith("\n") ? body : body + "\n");
      files++;
    }
  }
}
console.log(`Split ${files} source files into ${outDir}`);
