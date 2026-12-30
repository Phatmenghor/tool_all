import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { buildZipBytes, MAX_ENTRIES, readZipMembers } from "../common";

const enc = (s: string) => new TextEncoder().encode(s);
const zipOf = async (files: Record<string, string | null>) => {
  const z = new JSZip();
  for (const [name, body] of Object.entries(files)) {
    if (body === null) z.folder(name);
    else z.file(name, body);
  }
  return z.generateAsync({ type: "uint8array" });
};
const text = (d: Uint8Array | null) => new TextDecoder().decode(d ?? new Uint8Array());

describe("readZipMembers safety and correctness", () => {
  it("reads a valid ZIP", async () => {
    const out = await readZipMembers(await zipOf({ "a.txt": "alpha", "b.txt": "beta" }));
    expect(out.map((m) => [m.name, text(m.data)])).toEqual([
      ["a.txt", "alpha"],
      ["b.txt", "beta"],
    ]);
  });

  it("reads nested directories and keeps their structure", async () => {
    const out = await readZipMembers(await zipOf({ "d1/": null, "d1/d2/deep.txt": "x", "d1/d2/": null }));
    const names = out.map((m) => m.name);
    expect(names).toContain("d1/d2/deep.txt");
    expect(out.find((m) => m.name === "d1/d2/deep.txt")?.data).not.toBeNull();
  });

  it("handles an empty ZIP", async () => {
    expect(await readZipMembers(await zipOf({}))).toEqual([]);
  });

  it("rejects an invalid file", async () => {
    await expect(readZipMembers(enc("this is not a zip file at all"))).rejects.toBeTruthy();
    await expect(readZipMembers(new Uint8Array(0))).rejects.toBeTruthy();
    const truncated = (await zipOf({ "a.txt": "alpha" })).slice(0, 20);
    await expect(readZipMembers(truncated)).rejects.toBeTruthy();
  });

  it.each(["../evil.txt", "ok/../../evil.txt", "..\\evil.txt", "/etc/passwd", "C:/win/evil.txt"])(
    "rejects unsafe entry name %s",
    async (name) => {
      const z = new JSZip();
      z.file("placeholder-name-xx", "pwn");
      const bytes = await z.generateAsync({ type: "uint8array" });
      // Rename the entry inside both the local header and the central directory (same length required).
      const target = enc("placeholder-name-xx");
      const wanted = enc(name.padEnd(target.length, "_").slice(0, target.length));
      let patched = 0;
      for (let i = 0; i + target.length <= bytes.length; i++) {
        if (target.every((b, k) => bytes[i + k] === b)) {
          bytes.set(wanted, i);
          patched++;
        }
      }
      expect(patched).toBeGreaterThanOrEqual(2);
      await expect(readZipMembers(bytes)).rejects.toMatchObject({ code: "UNSAFE_ARCHIVE" });
    },
  );

  it("skips macOS junk entries", async () => {
    const out = await readZipMembers(await zipOf({ "a.txt": "x", "__MACOSX/._a.txt": "j", ".DS_Store": "j" }));
    expect(out.map((m) => m.name)).toEqual(["a.txt"]);
  });

  it("round-trips a reasonably large archive", async () => {
    const members = Array.from({ length: 500 }, (_, i) => ({ name: `dir${i % 10}/file-${i}.txt`, data: enc(`content ${i} `.repeat(200)) }));
    members.push({ name: "big.bin", data: new Uint8Array(5 * 1024 * 1024).fill(7) });
    const bytes = await buildZipBytes(members);
    const out = await readZipMembers(bytes);
    expect(out.filter((m) => m.data !== null)).toHaveLength(501);
    expect(text(out.find((m) => m.name === "dir3/file-3.txt")!.data)).toBe("content 3 ".repeat(200));
    expect(out.find((m) => m.name === "big.bin")!.data!.length).toBe(5 * 1024 * 1024);
  }, 30000);

  it("refuses archives with too many entries", async () => {
    const files: Record<string, string> = {};
    for (let i = 0; i <= MAX_ENTRIES; i++) files[`f${i}.txt`] = "";
    await expect(readZipMembers(await zipOf(files))).rejects.toMatchObject({ code: "ARCHIVE_TOO_LARGE" });
  }, 30000);
});
