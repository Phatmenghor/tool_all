/* Known-answer test helper. Test titles are "[slug] oracle | what" so a JSON test report maps back to tool slugs. */
import { spawnSync } from "node:child_process";
import { expect, it } from "vitest";
import { FileOut, TextOut } from "../../shared/report";

export type Out = { text: string; obj: any; bytes: Buffer; raw: unknown };
type Engines = Record<string, unknown>;

export const enc = (s: string, e: BufferEncoding = "utf8") => Buffer.from(s, e);

export function fakeFile(bytes: Buffer, name = "a.bin", type = "application/octet-stream"): File {
  const ab = () => Promise.resolve(Uint8Array.from(bytes).buffer);
  return {
    name,
    type,
    size: bytes.length,
    arrayBuffer: ab,
    text: async () => bytes.toString("utf8"),
    slice: (a = 0, b = bytes.length) => fakeFile(bytes.subarray(a, b), name, type),
  } as unknown as File;
}

export function python(code: string, stdin = ""): string {
  const r = spawnSync("python3", ["-I", "-c", code], { input: stdin, encoding: "utf8" });
  if (r.status !== 0) throw new Error(r.stderr);
  return r.stdout;
}

export function runner(engines: Engines) {
  return async (slug: string, input: string, options: Record<string, unknown> = {}, files: File[] = []): Promise<Out> => {
    const t = engines[slug] as any;
    if (!t) throw new Error(`unknown slug ${slug}`);
    const fn = typeof t === "function" ? t : (t.run ?? null);
    const raw: any = await fn({ text: input, options: { input, ...options }, files });
    if (raw instanceof TextOut) return { text: raw.text, obj: raw.meta, bytes: Buffer.from(raw.text), raw };
    if (raw instanceof FileOut) {
      const bytes = Buffer.from(
        await new Promise<ArrayBuffer>((res, rej) => {
          const fr = new FileReader();
          fr.onload = () => res(fr.result as ArrayBuffer);
          fr.onerror = rej;
          fr.readAsArrayBuffer(raw.blob);
        }),
      );
      return { text: bytes.toString("utf8"), obj: raw.summary ?? {}, bytes, raw };
    }
    return { text: JSON.stringify(raw), obj: raw, bytes: Buffer.alloc(0), raw };
  };
}

/** Registers one known-answer case. `check` must only use expected values that do not come from the engine under test. */
export function makeKat(run: ReturnType<typeof runner>) {
  return (
    slug: string,
    oracle: string,
    input: string,
    options: Record<string, unknown>,
    check: (o: Out) => void | Promise<void>,
    files: File[] = [],
  ) => {
    it(`[${slug}] ${oracle} | ${JSON.stringify(input).slice(0, 40)} ${JSON.stringify(options).slice(0, 60)}`, async () => {
      await check(await run(slug, input, options, files));
    });
  };
}

export const eq = (want: string) => (o: Out) => expect(o.text.replace(/\n$/, "")).toBe(want);
export const has =
  (...parts: (string | RegExp)[]) =>
  (o: Out) => {
    for (const p of parts) typeof p === "string" ? expect(o.text).toContain(p) : expect(o.text).toMatch(p);
  };
export const fields = (want: Record<string, unknown>) => (o: Out) => expect(o.obj).toMatchObject(want);
export const bytesAre = (want: Buffer) => (o: Out) => expect(o.bytes.toString("hex")).toBe(want.toString("hex"));

/** Invalid input must be rejected. */
export function rejects(run: ReturnType<typeof runner>, slug: string, input: string, options: Record<string, unknown> = {}) {
  it(`[${slug}] rejects invalid | ${JSON.stringify(input).slice(0, 40)} ${JSON.stringify(options).slice(0, 40)}`, async () => {
    await expect(run(slug, input, options)).rejects.toThrow();
  });
}
