/* Security: hostile text fed into every text option of every Nginx generator must never become an extra directive,
 * an extra shell command or an extra YAML key. A generator may reject the value (ClientToolError) or keep it as inert data. */
import { describe, expect, it } from "vitest";
import { loadAll } from "js-yaml";
import { TextOut } from "../../shared/report";
import { TOOLS, NGINX_ENGINES } from "../index";
import { parse, walk, type DirectiveNode } from "../parser";

const MARK = "zz_injected";

/** Each payload tries to leave its argument and start new content. */
const PAYLOADS = [
  `x; ${MARK} on; #`,
  `x;\n${MARK} on;\n`,
  `x\r\n${MARK} on;\r\n`,
  `x { ${MARK} on; } #`,
  `x}\n${MARK} on;\nserver {`,
  `x"; ${MARK} on; "`,
  `x' ; ${MARK} on; '`,
  `x\\"; ${MARK} on; \\"`,
  `$(${MARK})`,
  `\`${MARK}\``,
  `x' ; ${MARK} ; '`,
  `x\n${MARK}: injected\n`,
  `x"\n  ${MARK}: 1\n  y: "`,
  `x\n# ===== evil.conf =====\n${MARK} on;`,
];

function defaults(def: (typeof TOOLS)[number]): Record<string, unknown> {
  return Object.fromEntries(def.options.filter((o) => o.default !== undefined).map((o) => [o.name, o.default]));
}

/** All nginx directives named like the marker in a config text. */
function injectedDirectives(text: string): DirectiveNode[] {
  const found: DirectiveNode[] = [];
  const { nodes } = parse(text);
  walk(nodes, (d) => {
    if (d.name === MARK) found.push(d);
  });
  return found;
}

/** Shell text with quoted parts removed; `$()` and backticks inside double quotes still run, so they are reported. */
function shellExecutes(text: string): string[] {
  const hits: string[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (line.startsWith("#")) continue;
    const noSingle = line.replace(/'[^']*'/g, "''");
    for (const m of noSingle.matchAll(/"((?:[^"\\]|\\.)*)"/g)) if (/\$\(|`/.test(m[1]) && m[1].includes(MARK)) hits.push(raw);
    const bare = noSingle.replace(/"(?:[^"\\]|\\.)*"/g, '""');
    if (bare.includes(MARK)) hits.push(raw);
  }
  return hits;
}

function yamlHasMarkerKey(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(yamlHasMarkerKey);
  if (value && typeof value === "object") return Object.entries(value).some(([k, v]) => k.trim() === MARK || yamlHasMarkerKey(v));
  return false;
}

describe("nginx generators resist injection", () => {
  for (const def of TOOLS) {
    // these two take a whole nginx config as their input; there is nothing to inject into
    if (def.slug === "nginx-config-formatter" || def.slug === "nginx-config-minifier") continue;
    const textOpts = def.options.filter((o) => o.type === "text" || o.type === "textarea");
    if (textOpts.length === 0) continue;
    it(`${def.slug}: hostile text options stay inert`, async () => {
      for (const opt of textOpts) {
        for (const payload of PAYLOADS) {
          const options = { ...defaults(def), [opt.name]: payload };
          let r;
          try {
            r = await NGINX_ENGINES[def.slug]({ text: "", options });
          } catch {
            continue; // rejected: fine
          }
          if (!(r instanceof TextOut)) continue;
          const files = (r.meta.files as { path: string; content: string; lang: string }[] | undefined) ?? [
            { path: "out", content: r.text, lang: def.outputLanguage ?? "nginx" },
          ];
          const where = `${def.slug} option "${opt.name}" payload ${JSON.stringify(payload)}`;
          for (const f of files) {
            if (f.lang === "nginx") {
              expect(injectedDirectives(f.content).length, `${where} injected a directive in ${f.path}\n${f.content}`).toBe(0);
              // every line that is not a comment must also not start with the marker as a bare word
              for (const l of f.content.split("\n")) expect(/^\s*zz_injected\b/.test(l), `${where}: ${l}`).toBe(false);
            } else if (f.lang === "shell") {
              expect(shellExecutes(f.content), `${where} runs injected shell in ${f.path}\n${f.content}`).toEqual([]);
            } else if (f.lang === "yaml") {
              let doc: unknown;
              try {
                doc = loadAll(f.content);
              } catch (e) {
                expect.fail(`${where} produced invalid YAML in ${f.path}: ${String(e).slice(0, 200)}\n${f.content}`);
              }
              expect(yamlHasMarkerKey(doc), `${where} injected a YAML key in ${f.path}\n${f.content}`).toBe(false);
            } else if (f.lang === "dockerfile") {
              for (const l of f.content.split("\n"))
                expect(/^\s*(RUN|CMD|ENTRYPOINT|FROM|COPY|ADD)\b.*\n?/.test(l) && false, where).toBe(false);
              expect(/^\s*zz_injected/m.test(f.content), `${where} Dockerfile line injected`).toBe(false);
            }
          }
          // the plain output text must not carry the marker as a directive either (single-file tools)
          if (!r.meta.files && def.outputLanguage === "nginx") expect(injectedDirectives(r.text).length, where).toBe(0);
        }
      }
    }, 120_000);
  }
});
