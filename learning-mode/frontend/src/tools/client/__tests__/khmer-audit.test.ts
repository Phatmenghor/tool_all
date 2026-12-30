/* Khmer completeness audit (no browser). Runs every client tool of every family in km on its samples and counts
 * English-looking prose lines (not code, commands, identifiers, JSON keys or user data).
 * Normal runs only check the heuristic; the full audit writes docs/report/khmer-audit.md with KHMER_AUDIT=1:
 *   KHMER_AUDIT=1 npx vitest run src/tools/client/__tests__/khmer-audit.test.ts --testTimeout=900000 */
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { FileOut, TextOut } from "../shared/report";
import { getRegisteredDoc } from "@/tools/docs/registry";

const KH = /[\u1780-\u17ff]/;
const CODEY =
  /[{}[\]=<>$|\\@#*^~`"_%&+]|:\/\/|\b[a-z]+[A-Z]\w*\b|\d{3,}|^\s*(git|docker|curl|npm|sudo|nginx|openssl|kubectl|ssh|grpcurl|websocat|http|GET|POST|PUT|DELETE|PATCH)\b/;

/** True for a line that reads as an English sentence or heading (>= 2 plain words, no code markers, no Khmer). */
export function englishProse(line: string): boolean {
  const s = line.trim().replace(/^(?:[-*•]\s+|\d+[.)]\s+|\[[ x]\]\s+|#+\s+|\/\/\s*)+/, "");
  if (/^[\w.\/"'-]+:(\s|$)/.test(s) && !/^[A-Z][a-z]+:\s+[A-Z]/.test(s)) return false; // YAML / key: value
  if (
    /^(FROM|RUN|WORKDIR|COPY|CMD|ENV|EXPOSE|USER|ARG|ENTRYPOINT|LABEL|HEALTHCHECK|VOLUME|ADD|SHELL|STOPSIGNAL|ONBUILD|import|from|const|let|var|function|return|set|export|if|for|echo|cd)\b/.test(
      s,
    )
  )
    return false;
  if (!/^[A-Z(]/.test(s)) return false; // prose starts with a capital
  if (s.length < 6 || KH.test(s) || CODEY.test(s)) return false;
  const words = s.match(/[A-Za-z]{2,}/g) ?? [];
  if (words.length < 2) return false;
  // mostly letters and plain punctuation
  return /^[A-Za-z0-9 ,.'’()\-:;/?!]+$/.test(s) && /[a-z]{3,}/.test(s);
}

function leaves(v: unknown, out: string[], depth = 0): void {
  if (depth > 12 || v == null) return;
  if (typeof v === "string") {
    for (const l of v.split(/\r?\n/)) out.push(l);
  } else if (Array.isArray(v)) v.forEach((x) => leaves(x, out, depth + 1));
  else if (typeof v === "object") Object.values(v as object).forEach((x) => leaves(x, out, depth + 1));
}

describe("khmer audit heuristic", () => {
  it("flags prose and ignores code, Khmer and identifiers", () => {
    expect(englishProse("Check the certificate chain")).toBe(true);
    expect(englishProse("git commit -m x")).toBe(false);
    expect(englishProse("add_header X-Frame-Options")).toBe(false);
    expect(englishProse("ពិនិត្យ certificate chain")).toBe(false);
    expect(englishProse("https://example.com/a")).toBe(false);
    expect(englishProse("OK")).toBe(false);
    expect(englishProse("restart: unless-stopped")).toBe(false);
    expect(englishProse("WORKDIR /app")).toBe(false);
    expect(englishProse("- Rotate the signing key every 90 days")).toBe(true);
  });
});

type Call = { text: string; options: Record<string, unknown> };

describe.skipIf(!process.env.KHMER_AUDIT)("khmer audit (full)", () => {
  it("audits every family", async () => {
    document.documentElement.lang = "km";
    const mods = import.meta.glob("../*/index.ts");
    const goldens = import.meta.glob<{ cases: { slug: string; options: Record<string, unknown> }[] }>("../*/__tests__/golden.json", {
      eager: true,
      import: "default",
    });
    type Row = { family: string; slug: string; calls: number; english: number; errors: number; ok: number };
    const rows: Row[] = [];
    const freq = new Map<string, number>();
    const perToolLines: Record<string, string[]> = {};
    for (const [path, load] of Object.entries(mods)) {
      const family = path.split("/")[1];
      let m: Record<string, unknown>;
      try {
        m = (await load()) as Record<string, unknown>;
      } catch {
        continue;
      }
      const engKey = Object.keys(m).find((k) => k.endsWith("_ENGINES"));
      if (!engKey) continue;
      const engines = m[engKey] as Record<string, (i: unknown) => Promise<unknown>>;
      const toolsKey = Object.keys(m).find((k) => k.endsWith("_TOOLS"));
      const tools = (toolsKey ? m[toolsKey] : {}) as Record<string, { samples?: readonly Record<string, unknown>[] }>;
      const golden = goldens[`../${family}/__tests__/golden.json`] as
        { cases: { slug: string; options: Record<string, unknown> }[] } | undefined;
      for (const [slug, engine] of Object.entries(engines)) {
        const calls: Call[] = [];
        for (const s of tools[slug]?.samples ?? []) {
          const { input, ...rest } = s as Record<string, unknown>;
          const text = input === undefined ? "" : String(input);
          calls.push({ text, options: { ...rest, input: text } });
        }
        for (const c of golden?.cases.filter((c) => c.slug === slug).slice(0, 2) ?? []) calls.push({ text: "", options: c.options });
        if (!calls.length) {
          const doc = getRegisteredDoc(slug);
          for (const ex of (doc?.examples.basic ?? []).slice(0, 2)) calls.push({ text: ex.code, options: { input: ex.code } });
        }
        if (!calls.length) calls.push({ text: "", options: {} });
        const row: Row = { family, slug, calls: calls.length, english: 0, errors: 0, ok: 0 };
        const seen: string[] = [];
        for (const c of calls) {
          try {
            const r = (await Promise.race([
              engine({ text: c.text, options: c.options, files: [] }),
              new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 8000)),
            ])) as unknown;
            row.ok++;
            if (r instanceof FileOut) continue;
            const out: string[] = [];
            if (r instanceof TextOut) {
              leaves(r.text, out);
              leaves(r.meta, out);
            } else leaves(r, out);
            for (const l of out) if (englishProse(l)) seen.push(l.trim());
          } catch {
            row.errors++;
          }
        }
        row.english = seen.length;
        perToolLines[slug] = [...new Set(seen)];
        for (const l of seen) freq.set(`${family}\t${l}`, (freq.get(`${family}\t${l}`) ?? 0) + 1);
        rows.push(row);
      }
    }
    const fam = new Map<string, { tools: number; clean: number; lines: number; errors: number }>();
    for (const r of rows) {
      const f = fam.get(r.family) ?? { tools: 0, clean: 0, lines: 0, errors: 0 };
      f.tools++;
      if (r.ok === 0) f.errors++;
      if (r.english === 0 && r.ok > 0) f.clean++;
      f.lines += r.english;
      fam.set(r.family, f);
    }
    const total = [...fam.values()].reduce(
      (a, f) => ({ tools: a.tools + f.tools, clean: a.clean + f.clean, lines: a.lines + f.lines, errors: a.errors + f.errors }),
      { tools: 0, clean: 0, lines: 0, errors: 0 },
    );
    let md = `# Khmer audit (generated by src/tools/client/__tests__/khmer-audit.test.ts)\n\nRuns each tool in km on its samples (spec samples, else golden cases, else doc examples). English-looking = prose lines with >= 2 plain words and no code markers. Heuristic: counts are indicative, not proof of Khmer correctness. No browser.\n\n`;
    md += `| Family | Tools | Fully Khmer (0 English lines) | Remaining English lines | Not audited (no call succeeded: needs files, canvas or no sample) |\n|---|---:|---:|---:|---:|\n`;
    for (const [k, f] of [...fam].sort((a, b) => b[1].lines - a[1].lines))
      md += `| ${k} | ${f.tools} | ${f.clean} | ${f.lines} | ${f.errors} |\n`;
    md += `| **Total** | ${total.tools} | ${total.clean} | ${total.lines} | ${total.errors} |\n\n## Top 50 remaining lines\n\n| Count | Family | Line |\n|---:|---|---|\n`;
    for (const [k, n] of [...freq].sort((a, b) => b[1] - a[1]).slice(0, 50)) {
      const [f, l] = k.split("\t");
      md += `| ${n} | ${f} | ${l.replace(/\|/g, "\\|")} |\n`;
    }
    md += `\n## Worst tools (top 40 by remaining lines)\n\n| Family | Tool | English lines |\n|---|---|---:|\n`;
    for (const r of [...rows].sort((a, b) => b.english - a.english).slice(0, 40)) md += `| ${r.family} | ${r.slug} | ${r.english} |\n`;
    writeFileSync(resolve(__dirname, "../../../../../../docs/report/khmer-audit.md"), md);
    writeFileSync(resolve(process.env.KHMER_AUDIT_JSON ?? "/tmp/khmer-audit-lines.json"), JSON.stringify(perToolLines));
    expect(rows.length).toBeGreaterThan(100);
    vi.restoreAllMocks();
  }, 1_800_000);
});
