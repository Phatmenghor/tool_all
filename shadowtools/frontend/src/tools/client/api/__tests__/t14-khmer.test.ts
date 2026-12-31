/* Khmer mode for the API tools: verdict tags, headings, fix hints, dry-run notes and OWASP text are Khmer; English is unchanged. */
import { afterEach, describe, expect, it } from "vitest";
import { API_TOOLS } from "..";
import { TextOut } from "../../shared/report";
import { khApiLine, localizeApi } from "../core/kh";

const KHMER = /[\u1780-\u17ff]/;
const setLang = (l: string) => document.documentElement.setAttribute("lang", l);
afterEach(() => setLang("en"));

async function run(slug: string, i = 0): Promise<string> {
  const t = API_TOOLS[slug];
  const s = t.samples[i];
  const r = await t.run({
    text: s.input ?? "",
    options: {
      ...Object.fromEntries(t.options.filter((o) => o.default !== undefined).map((o) => [o.name, o.default])),
      ...(s.options ?? {}),
    },
  } as never);
  return r instanceof TextOut ? r.text : JSON.stringify(r);
}

const CASES: [string, RegExp][] = [
  ["owasp-api-security-checklist", /Broken Object Level Authorization|Weak or wrongly implemented|Rate-limit and monitor/],
  ["rest-api-best-practices-checker", /\[PASS\]|\[FAIL\]|Collections are plural|fix: /],
  ["graphql-breaking-change-detector", /was removed|was added|fix: /],
  ["api-security-configuration-analyzer", /\[HIGH\]|\[MEDIUM\]|Fix: |is enabled/],
  ["mqtt-client", /== Connection plan ==|== Handshake sent by the browser ==|Dry run: nothing was sent/],
  ["websocket-connection-tester", /== Connection plan ==|Dry run: nothing was sent|WebSocket connection test/],
  ["webhook-receiver", /# Webhook Receiver|## What your endpoint should answer|Starter receiver/],
  ["http-status-code-inspector", /Typical use: |Retry: do not retry|Defined in: |\[ERROR\] 401/],
];

describe("API tools in Khmer", () => {
  it.each(CASES)("%s output is Khmer with no English heading or verdict", async (slug, english) => {
    const en = await run(slug);
    expect(en).toMatch(english);
    setLang("km");
    const km = await run(slug);
    expect(km).toMatch(KHMER);
    expect(km).not.toMatch(english);
    setLang("en");
    expect(await run(slug)).toBe(en);
  });

  it("identifiers, codes and numbers inside translated lines are kept", () => {
    setLang("km");
    expect(khApiLine("[HIGH] CFG-DEBUG: Debug / development mode is enabled. (line 6)")).toBe(
      "[ខ្ពស់] CFG-DEBUG: របៀប debug / អភិវឌ្ឍត្រូវបានបើក។ (បន្ទាត់ 6)",
    );
    expect(khApiLine("- [FIELD_REMOVED] Field Query.search was removed.")).toContain("Query.search");
    expect(khApiLine("Total response time: 292 ms")).toMatch(/292 ms/);
    expect(khApiLine("POST https://api.example.com/v1/users")).toBe("POST https://api.example.com/v1/users");
    expect(khApiLine("user text that is not known")).toBe("user text that is not known");
  });

  it("English and non-Khmer pages are returned untouched", () => {
    const r = new TextOut("Dry run: nothing was sent.\n", "x.txt");
    expect(localizeApi(r)).toBe(r);
    setLang("km");
    expect((localizeApi(r) as TextOut).text).toMatch(KHMER);
  });
});
