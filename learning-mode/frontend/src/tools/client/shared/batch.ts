/* Lets a one-file media tool take several files: each is processed in turn, and the results come back as a list
 * with one ZIP of everything that worked. One file behaves exactly as before. */
import { zipSync } from "fflate";
import type { ClientBatchItem } from "../../types";
import { ClientToolError, FileOut } from "./report";
import type { ReportEngine } from "./report";
import { runtimeT } from "@/i18n/runtime";

const sizeText = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(2)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const unique = (name: string, seen: Set<string>) => {
  let out = name;
  for (let i = 2; seen.has(out); i++) out = name.replace(/(\.[^.]+)?$/, (ext) => `-${i}${ext}`);
  seen.add(out);
  return out;
};

/** The trim tools can carry a different part for each file: options.ranges is JSON {"name|size": {start, end, length}}. */
export const rangeKey = (f: { name: string; size: number }) => `${f.name}|${f.size}`;
function perFile(options: Record<string, unknown>, f: File): Record<string, unknown> {
  if (typeof options.ranges !== "string" || !options.ranges) return options;
  let all: Record<string, Record<string, unknown>> = {};
  try {
    all = JSON.parse(options.ranges);
  } catch {
    return options;
  }
  const { start: _s, end: _e, length: _l, ranges: _r, ...rest } = options; // a file nobody touched keeps the tool's defaults
  return { ...rest, ...(all[rangeKey(f)] ?? {}) };
}

export function withBatch(engine: ReportEngine, zipName = "videos.zip"): ReportEngine {
  return async (input) => {
    const files = input.files ?? [];
    if (files.length < 2) return engine(input);
    const items: ClientBatchItem[] = [];
    const zipEntries: Record<string, Uint8Array> = {};
    const seen = new Set<string>();
    let firstError: unknown;
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      try {
        const out = await engine({
          ...input,
          files: [f],
          options: perFile(input.options, f),
          onProgress: (pct, detail) =>
            input.onProgress?.(Math.round(((i + pct / 100) / files.length) * 98), `${i + 1} / ${files.length} · ${detail ?? f.name}`),
        });
        if (!(out instanceof FileOut)) throw new ClientToolError("NO_FILE", runtimeT("engineErrors.shared.producedNoFile", { f: f.name }));
        const name = unique(out.filename, seen);
        zipEntries[name] = new Uint8Array(await out.blob.arrayBuffer());
        items.push({ input: f.name, status: "ok", outputName: name, mime: out.blob.type, sizeBytes: out.blob.size, blob: out.blob });
      } catch (e) {
        firstError ??= e;
        items.push({ input: f.name, status: "error", error: e instanceof Error ? e.message : String(e) });
      }
    }
    const ok = items.filter((x) => x.status === "ok");
    if (!ok.length)
      throw firstError instanceof Error
        ? firstError
        : new ClientToolError("BATCH_FAILED", runtimeT("engineErrors.shared.noneOfTheFilesCould"));
    const zip = zipSync(zipEntries, { level: 0 }); // media is mostly compressed already, so the ZIP only bundles it
    return new FileOut(
      new Blob([zip.slice().buffer], { type: "application/zip" }),
      zipName,
      {
        [runtimeT("engineErrors.shared.zipFiles")]: ok.length,
        [runtimeT("engineErrors.shared.zipFailed")]: items.length - ok.length,
        [runtimeT("engineErrors.shared.zipSize")]: sizeText(zip.length),
      },
      items,
    );
  };
}
