/* Reference tools: structure, real content checks (ASCII, UTF, Base64 vectors, entities, BOMs), EN/KH parity. */
import { describe, expect, it } from "vitest";
import { CODEPOINT2NAME } from "../../shared/html";
import { REFERENCE_TOOLS } from "../reference";
import { blockEntries } from "../reference/data-unicode";
import manifest from "../../../../../../../docs/encoding-tools-manifest.json";

type Match = { section: string; term: string; description: string; example: string; notes: string };
type Out = {
  locale: string;
  totalEntries: number;
  matchCount: number;
  shown: number;
  matches: Match[];
  sections: { id: string; entries: number }[];
};
const run = async (slug: string, options: Record<string, unknown> = {}): Promise<Out> =>
  (await REFERENCE_TOOLS[slug].run({ text: "", options })) as unknown as Out;
const NUMERIC = new Set(["table", "behaviour", "examples", "digits", "powers", "alphabet", "vectors"]);
const KHMER = /[\u1780-\u17ff]/;

describe("reference group coverage", () => {
  const slugs = (manifest as { tools: { slug: string; groupSlug: string }[] }).tools
    .filter((t) => t.groupSlug === "learning-and-references")
    .map((t) => t.slug);
  it("implements exactly the 25 manifest slugs", () => {
    expect(slugs).toHaveLength(25);
    expect(Object.keys(REFERENCE_TOOLS).sort()).toEqual([...slugs].sort());
  });
  for (const slug of slugs) {
    it(`${slug}: metadata, samples, content and Khmer`, async () => {
      const t = REFERENCE_TOOLS[slug];
      expect(KHMER.test(t.nameKh)).toBe(true);
      expect(KHMER.test(t.desc[1])).toBe(true);
      expect(KHMER.test(t.use[1])).toBe(true);
      for (const o of t.options) expect(o.desc, `${slug}.${o.name}`).toBeTruthy();
      for (const s of t.samples) {
        const r = (await t.run({ text: "", options: { input: undefined, ...s.options } })) as unknown as Out;
        expect(r.matchCount).toBeGreaterThan(0);
        expect(r.matches.length).toBeGreaterThan(0);
        expect(JSON.stringify(r)).not.toMatch(/NaN|undefined/);
      }
      const all = await run(slug, { limit: 1000 });
      expect(all.totalEntries).toBeGreaterThanOrEqual(12);
      expect(all.matchCount).toBe(all.totalEntries);
      const kh = await run(slug, { locale: "kh", limit: 1000 });
      expect(kh.locale).toBe("kh");
      const prose = kh.matches.filter((m) => !NUMERIC.has(m.section));
      const withKhmer = prose.filter((m) => KHMER.test(m.description)).length;
      expect(withKhmer / prose.length).toBeGreaterThan(0.9);
      for (const m of kh.matches) expect(m.description.length).toBeGreaterThan(1);
      const en = await run(slug, { locale: "en", limit: 1000 });
      for (const m of en.matches) expect(m.description.length).toBeGreaterThan(1);
      const keys = new Set<string>();
      for (const m of all.matches) {
        const k = `${m.section}\u0000${m.term}`;
        expect(keys.has(k), `${slug}: duplicate ${k}`).toBe(false);
        keys.add(k);
      }
    });
  }
});

describe("search, section and limit", () => {
  it("filters and limits", async () => {
    const r = await run("ascii-reference", { search: "line feed" });
    expect(r.matches.some((m) => m.term === "LF")).toBe(true);
    expect((await run("ascii-reference", { section: "control" })).matchCount).toBe(33);
    expect((await run("ascii-reference", { section: "printable" })).matchCount).toBe(95);
    const lim = await run("hexadecimal-reference", { limit: 5 });
    expect(lim.matches).toHaveLength(5);
    expect(lim.shown).toBe(5);
    expect(lim.matchCount).toBeGreaterThan(250);
    expect((await run("ascii-reference", { search: "zzzz-no-such" })).matchCount).toBe(0);
  });
});

describe("real content", () => {
  it("ASCII", async () => {
    const p = (await run("ascii-reference", { section: "printable", limit: 200 })).matches;
    expect(p.find((m) => m.term === "A")!.notes).toBe("dec 65  hex 41  oct 101  bin 01000001");
    expect(p.find((m) => m.term === "SP")!.notes).toContain("dec 32  hex 20");
    expect(p.find((m) => m.term === "~")!.notes).toContain("dec 126");
    expect(p.find((m) => m.term === "|")!.description).toMatch(/Vertical line/);
    expect(p.find((m) => m.term === "\\")!.notes).toContain("dec 92");
    const c = (await run("ascii-reference", { section: "control", limit: 200 })).matches;
    expect(c.find((m) => m.term === "ESC")!.notes).toContain("dec 27  hex 1B");
    expect(c.find((m) => m.term === "DEL")!.notes).toContain("dec 127");
    expect(c.find((m) => m.term === "BEL")!.notes).toContain("dec 7 ");
  });
  it("UTF-8, UTF-16, UTF-32", async () => {
    const u8 = (await run("utf-8-reference", { section: "examples", limit: 50 })).matches;
    const get = (t: string) => u8.find((m) => m.term === t)!.description;
    expect(get("U+20AC")).toContain("E2 82 AC");
    expect(get("U+1780")).toContain("E1 9E 80");
    expect(get("U+1F600")).toContain("F0 9F 98 80");
    expect(get("U+10FFFF")).toContain("F4 8F BF BF");
    expect(get("U+00E9")).toContain("C3 A9");
    const u16 = (await run("utf-16-reference", { section: "examples", limit: 50 })).matches;
    expect(u16.find((m) => m.term === "U+1F600")!.description).toContain("D83D DE00");
    expect(u16.find((m) => m.term === "U+10FFFF")!.description).toContain("DBFF DFFF");
    expect(u16.find((m) => m.term === "U+10000")!.description).toContain("D800 DC00");
    expect(u16.find((m) => m.term === "U+1D11E")!.description).toContain("D834 DD1E");
    expect(u16.find((m) => m.term === "U+0041")!.description).toContain("UTF-16LE 41 00");
    const u32 = (await run("utf-32-reference", { section: "examples" })).matches;
    expect(u32.find((m) => m.term === "U+1F600")!.description).toContain("UTF-32LE 00 F6 01 00");
  });
  it("Base64 and Base64URL (RFC 4648 section 10 vectors)", async () => {
    const v = (await run("base64-reference", { section: "vectors" })).matches.map((m) => m.description.split("= ")[1]);
    expect(v).toEqual(["(empty)", "Zg==", "Zm8=", "Zm9v", "Zm9vYg==", "Zm9vYmE=", "Zm9vYmFy"]);
    const a = (await run("base64-reference", { section: "alphabet", limit: 100 })).matches;
    expect(a).toHaveLength(64);
    expect(a[62].example).toBe("+");
    expect(a[63].example).toBe("/");
    const d = (await run("base64url-reference", { section: "differences" })).matches;
    expect(d.some((m) => m.description.includes("Base64URL: -_8"))).toBe(true);
    const j = (await run("base64url-reference", { section: "jwt" })).matches[0].description;
    expect(j).toContain("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9");
  });
  it("Base encodings are computed by the real engine", async () => {
    const m = (await run("base-encoding-reference", { section: "encodings", limit: 50 })).matches;
    expect(m).toHaveLength(14);
    expect(m.find((x) => x.term === "base64")!.example).toContain('"Hello" -> SGVsbG8=');
    expect(m.find((x) => x.term === "base32")!.example).toContain("JBSWY3DP");
    expect(m.find((x) => x.term === "base16")!.example).toContain("48656C6C6F");
    expect(m.find((x) => x.term === "base58")!.example).toContain("9Ajdvzr");
  });
  it("numbers", async () => {
    const hx = (await run("hexadecimal-reference", { section: "table", limit: 300 })).matches;
    expect(hx).toHaveLength(256);
    expect(hx[255].description).toContain("FF");
    expect(hx[255].notes).toContain("bin 11111111");
    const bin = (await run("binary-number-reference", { section: "table", limit: 300 })).matches;
    expect(bin[65].description).toBe("65 = 01000001");
    const oc = (await run("octal-number-reference", { section: "table", limit: 300 })).matches;
    expect(oc[255].description).toContain("377");
    const nb = (await run("number-base-conversion-reference", { section: "table", limit: 50 })).matches;
    expect(nb.find((x) => x.term === "255")!.description).toContain("hex FF");
    expect(nb.find((x) => x.term === "1000")!.description).toContain("bin 1111101000");
    expect(nb.find((x) => x.term === "1000")!.example).toBe("base 36: RS");
  });
  it("Unicode blocks include the important ones", () => {
    const blocks = blockEntries();
    expect(blocks.length).toBeGreaterThanOrEqual(100);
    const find = (re: RegExp) => blocks.find((b) => re.test(b.en))!;
    expect(find(/^Khmer \(/).term).toBe("U+1780-U+17FF");
    expect(find(/^Khmer Symbols/).term).toBe("U+19E0-U+19FF");
    expect(find(/^Emoticons/).term).toBe("U+1F600-U+1F64F");
    expect(find(/^Thai/).term).toBe("U+0E00-U+0E7F");
    expect(find(/^Arabic \(/).term).toBe("U+0600-U+06FF");
    expect(find(/^CJK Unified Ideographs \(/).term).toBe("U+4E00-U+9FFF");
    expect(find(/^Basic Latin/).en).toContain("128 code points");
    for (const b of blocks) {
      const [lo, hi] = b.term.split("-").map((x) => parseInt(x.slice(2), 16));
      expect(hi).toBeGreaterThan(lo);
      expect((lo & 0xf) === 0 || lo === 0x10140).toBe(true);
    }
  });
  it("URL behaviour is computed by this engine", async () => {
    const b = (await run("url-encoding-reference", { section: "behaviour", limit: 50 })).matches;
    const sp = b.find((m) => m.term === "space")!.description;
    expect(sp).toContain("encodeURIComponent: %20");
    expect(sp).toContain("form (URLSearchParams): +");
    expect(b.find((m) => m.term === "/")!.description).toContain("encodeURI: (unchanged)");
    expect(b.find((m) => m.term === "&")!.description).toContain("encodeURIComponent: %26");
  });
  it("HTML entities", async () => {
    const h = (await run("html-entity-reference", { section: "html4", limit: 300 })).matches;
    expect(h).toHaveLength(Object.keys(CODEPOINT2NAME).length);
    expect(h).toHaveLength(252);
    const f = (t: string) => h.find((m) => m.term === t)!;
    expect(f("&copy;").example).toBe("\u00a9");
    expect(f("&copy;").notes).toBe("&#169; &#xA9;");
    expect(f("&Agrave;").description).toBe("Latin capital letter A with grave (U+00C0)");
    expect(f("&alpha;").description).toBe("Greek small letter alpha (U+03B1)");
    expect(f("&euro;").description).toContain("U+20AC");
    expect(f("&hearts;").example).toBe("\u2665");
    expect(h.filter((m) => m.description === m.term.slice(1, -1) || m.description.startsWith("&")).length).toBe(0);
    expect((await run("html-entity-reference", { section: "html5", limit: 100 })).matchCount).toBeGreaterThanOrEqual(40);
    expect((await run("xml-entity-reference", { section: "predefined" })).matchCount).toBe(5);
  });
  it("JWT, MIME, data URI and BOM", async () => {
    const s = (await run("jwt-encoding-reference", { section: "structure" })).matches[0].example;
    expect(s).toBe(
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c",
    );
    const claims = (await run("jwt-encoding-reference", { section: "claims", limit: 50 })).matches.map((m) => m.term);
    for (const c of ["iss", "sub", "aud", "exp", "nbf", "iat", "jti"]) expect(claims).toContain(c);
    const mh = (await run("mime-encoding-reference", { section: "headers" })).matches[0];
    expect(mh.example).toBe("=?UTF-8?B?Y2Fmw6k=?=");
    expect((await run("mime-encoding-reference", { search: "caf=C3=A9" })).matchCount).toBeGreaterThan(0);
    const du = (await run("data-uri-reference", { section: "syntax" })).matches;
    expect(du.find((m) => m.term === "Base64")!.example).toBe("data:text/plain;base64,SGVsbG8=");
    const bom = (await run("byte-order-mark-reference", { section: "table" })).matches;
    const bytes = (t: string) => bom.find((m) => m.term === t)!.description;
    expect(bytes("UTF-8")).toContain("EF BB BF");
    expect(bytes("UTF-16BE")).toContain("FE FF");
    expect(bytes("UTF-16LE")).toContain("FF FE.");
    expect(bytes("UTF-32BE")).toContain("00 00 FE FF");
    expect(bytes("UTF-32LE")).toContain("FF FE 00 00");
    const en = (await run("endianness-reference", { section: "examples" })).matches;
    expect(en.find((m) => m.term === "uint32 0x12345678")!.description).toBe("Big-endian: 12 34 56 78   Little-endian: 78 56 34 12");
    expect(en.find((m) => m.term === "float32 1.0")!.description).toContain("3F 80 00 00");
  });
  it("EN and KH sections are the same set", async () => {
    for (const slug of Object.keys(REFERENCE_TOOLS)) {
      const en = await run(slug, { locale: "en", limit: 1 });
      const kh = await run(slug, { locale: "kh", limit: 1 });
      expect(kh.sections.map((s) => s.id)).toEqual(en.sections.map((s) => s.id));
      expect(kh.totalEntries).toBe(en.totalEntries);
    }
  });
});
