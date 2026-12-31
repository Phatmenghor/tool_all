/* eslint-disable @typescript-eslint/no-explicit-any -- harness calls untyped tool tables */
/* R01c robustness harness (engine level, no browser): large input, boundary / empty / unicode / Khmer, repeat determinism,
 * controlled errors for invalid input. Covers crypto color git datagen sec (text engines) and qr image office archive
 * (file engines, small generated buffers). Audio / video engines need browser media APIs and are listed as DEFERRED TO OWNER.
 * Results are also written to R01C_OUT (json) when set, so the report can be generated from a run. */
import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import { COLOR_TOOLS } from "../color";
import { CRYPTO_TOOLS } from "../crypto";
import { DG_ENGINES, DG_TOOLS } from "../datagen";
import { GIT_ENGINES, GIT_TOOLS } from "../git";
import { SEC_ENGINES } from "../sec";
import { QR_ENGINES } from "../qr";
import { IMAGE_ENGINES } from "../image";
import { OFFICE_ENGINES } from "../office";
import { ARCHIVE_ENGINES } from "../archive";
import { ClientToolError } from "../shared/report";
import type { ReportEngine } from "../shared/report";

// jsdom has its own Uint8Array realm; OpenPGP.js checks instanceof against it. Browsers have a single realm.
vi.hoisted(() => {
  globalThis.Uint8Array = Object.getPrototypeOf(new TextEncoder().encode("")).constructor;
});

type Spec = { options?: readonly { name: string; default?: unknown }[]; run?: ReportEngine };
interface Entry {
  family: string;
  slug: string;
  run: ReportEngine;
  defaults: Record<string, unknown>;
  files: boolean;
}

function defaultsOf(spec: Spec | undefined): Record<string, unknown> {
  const o: Record<string, unknown> = {};
  for (const opt of spec?.options ?? []) if (opt.default !== undefined) o[opt.name] = opt.default;
  return o;
}
function fromTools(family: string, tools: Record<string, any>, engines?: Record<string, ReportEngine>): Entry[] {
  return Object.entries(tools).map(([slug, t]) => ({
    family,
    slug,
    run: engines?.[slug] ?? t.run,
    defaults: defaultsOf(t),
    files: !!t.files,
  }));
}
function fromEngines(family: string, eng: Record<string, ReportEngine>, files: boolean): Entry[] {
  return Object.entries(eng).map(([slug, run]) => ({ family, slug, run, defaults: {}, files }));
}

const TEXT: Entry[] = [
  ...fromTools("crypto", CRYPTO_TOOLS),
  ...fromTools("color", COLOR_TOOLS),
  ...fromTools("git", GIT_TOOLS, GIT_ENGINES),
  ...fromTools("datagen", DG_TOOLS, DG_ENGINES),
  ...fromEngines("sec", SEC_ENGINES as Record<string, ReportEngine>, false),
].filter((e) => typeof e.run === "function");
const FILE: Entry[] = [
  ...fromEngines("qr", QR_ENGINES, true),
  ...fromEngines("image", IMAGE_ENGINES, true),
  ...fromEngines("office", OFFICE_ENGINES, true),
  ...fromEngines("archive", ARCHIVE_ENGINES, true),
];

const RANDOM =
  /generator|random|fake|uuid|nonce|salt|keygen|key-pair|keypair|secret|password|token|otp|mock|sample|dummy|synthetic|lorem|shuffle|passphrase|seed|encrypt|aes|chacha|salsa|encryption|key-exchange|key-derivation|ml-kem|collision|benchmark|^dataset-|-dataset-|^dg-/i;

function stable(v: unknown): string {
  return JSON.stringify(v, (_k, x) => (x instanceof Blob ? `blob:${x.size}` : typeof x === "bigint" ? String(x) : x));
}
async function call(e: Entry, text: string, extra: Record<string, unknown> = {}, files: File[] = []) {
  const t0 = performance.now();
  try {
    const r = await e.run({ text, options: { ...e.defaults, ...extra }, files });
    return { ok: true as const, r, ms: performance.now() - t0 };
  } catch (err) {
    return { ok: false as const, err, ms: performance.now() - t0 };
  }
}
const controlled = (err: unknown) => err instanceof ClientToolError;
const describeErr = (err: unknown) => (err instanceof Error ? `${err.name}: ${err.message}`.slice(0, 160) : String(err));

const findings: { family: string; slug: string; check: string; detail: string }[] = [];
const rows: { family: string; slug: string; checks: string[] }[] = [];
const note = (e: Entry, check: string, detail: string) => findings.push({ family: e.family, slug: e.slug, check, detail });

const KH = "សួស្តី​ពិភពលោក ភាសាខ្មែរ 日本語 🙂 \u0000 \uFFFF";
const LARGE = "The quick brown fox jumps over the lazy dog 0123456789\n".repeat(20000); // ~1.1 MB
const GARBAGE = "\u0000\u0001{[<<>>\"'\\ \uD800 ]]]((( %%ZZ";

function png(w: number, h: number): Uint8Array {
  const crcT = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (b: Uint8Array) => {
    let c = 0xffffffff;
    for (const x of b) c = crcT[(c ^ x) & 255]! ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (t: string, d: Uint8Array) => {
    const o = new Uint8Array(12 + d.length);
    const dv = new DataView(o.buffer);
    dv.setUint32(0, d.length);
    for (let i = 0; i < 4; i++) o[4 + i] = t.charCodeAt(i);
    o.set(d, 8);
    dv.setUint32(8 + d.length, crc(o.subarray(4, 8 + d.length)));
    return o;
  };
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w);
  dv.setUint32(4, h);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const raw = new Uint8Array((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w * 3; x++) raw[y * (w * 3 + 1) + 1 + x] = (x * 7 + y * 13) & 255;
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", new Uint8Array()),
  ];
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
const toFile = (b: Uint8Array, name: string, type: string) => new File([b as BlobPart], name, { type });

describe("R01c text engines", () => {
  for (const e of TEXT) {
    it(`${e.family}/${e.slug}`, async () => {
      const checks: string[] = [];
      // empty + boundary + Khmer/unicode + garbage: resolve or ClientToolError only
      for (const [label, text] of [
        ["empty", ""],
        ["single-char", "a"],
        ["khmer-unicode", KH],
        ["garbage", GARBAGE],
      ] as const) {
        const c = await call(e, text);
        if (!c.ok && !controlled(c.err)) note(e, label, `uncontrolled ${describeErr(c.err)}`);
        if (c.ok) {
          try {
            stable(c.r);
          } catch (x) {
            note(e, label, `result not serialisable ${describeErr(x)}`);
          }
        }
        if (c.ms > 20000) note(e, label, `slow ${Math.round(c.ms)}ms`);
        checks.push(label);
      }
      // repeat determinism (shape only for random generators)
      const a = await call(e, "hello world");
      const b = await call(e, "hello world");
      if (a.ok !== b.ok) note(e, "repeat", "ok flag differs between runs");
      else if (a.ok && b.ok) {
        if (!RANDOM.test(e.slug) && stable(a.r) !== stable(b.r)) note(e, "repeat", "output differs between identical runs");
        if (RANDOM.test(e.slug) && Object.keys(a.r as object).join() !== Object.keys(b.r as object).join())
          note(e, "repeat-shape", "keys differ");
      }
      checks.push("repeat");
      // large input
      const big = await call(e, LARGE);
      if (!big.ok && !controlled(big.err)) note(e, "large-1MB", `uncontrolled ${describeErr(big.err)}`);
      if (big.ms > 60000) note(e, "large-1MB", `slow ${Math.round(big.ms)}ms`);
      checks.push(`large(${Math.round(big.ms)}ms)`);
      rows.push({ family: e.family, slug: e.slug, checks });
    }, 240000);
  }
});

describe("R01c file engines", () => {
  const sample = png(16, 12);
  for (const e of FILE) {
    it(`${e.family}/${e.slug}`, async () => {
      const checks: string[] = [];
      const none = await call(e, "");
      if (!none.ok && !controlled(none.err)) note(e, "no-input", `uncontrolled ${describeErr(none.err)}`);
      checks.push("no-input");
      const junk = new Uint8Array(4096).map((_, i) => (i * 131 + 7) & 255);
      const bad = await call(e, "", {}, [toFile(junk, "junk.bin", "application/octet-stream")]);
      if (!bad.ok && !controlled(bad.err)) note(e, "garbage-file", `uncontrolled ${describeErr(bad.err)}`);
      checks.push("garbage-file");
      const empty = await call(e, "", {}, [toFile(new Uint8Array(0), "empty.png", "image/png")]);
      if (!empty.ok && !controlled(empty.err)) note(e, "empty-file", `uncontrolled ${describeErr(empty.err)}`);
      checks.push("empty-file");
      const kh = await call(e, KH, {}, [toFile(sample, "រូបភាព.png", "image/png")]);
      if (!kh.ok && !controlled(kh.err)) note(e, "text+png", `uncontrolled ${describeErr(kh.err)}`);
      if (kh.ok) {
        const k2 = await call(e, KH, {}, [toFile(sample, "រូបភាព.png", "image/png")]);
        if (k2.ok && !RANDOM.test(e.slug) && stable(k2.r) !== stable(kh.r) && !/timestamp|date/.test(e.slug))
          note(e, "repeat", "differs between identical runs (file engines may embed timestamps)");
      }
      checks.push("text+png");
      const bigText = await call(e, LARGE);
      if (!bigText.ok && !controlled(bigText.err)) note(e, "large-1MB", `uncontrolled ${describeErr(bigText.err)}`);
      checks.push(`large(${Math.round(bigText.ms)}ms)`);
      rows.push({ family: e.family, slug: e.slug, checks });
    }, 240000);
  }
});

describe("R01c summary", () => {
  it("no uncontrolled errors, serialisation problems or non-determinism", () => {
    if (process.env.R01C_OUT) writeFileSync(process.env.R01C_OUT, JSON.stringify({ findings, rows }, null, 1));
    expect(findings).toEqual([]);
  });
});
