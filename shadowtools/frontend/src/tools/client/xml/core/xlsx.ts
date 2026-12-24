/* Bounds XLSX archive expansion before handing normalized bytes to ExcelJS. */
import { runtimeT } from "@/i18n/runtime";
import { ClientToolError } from "../../shared/report";

const EXPANDED_LIMIT = 8 * 1024 * 1024;
export const XLSX_LIMIT = 2 * 1024 * 1024;

function invalid(): never {
  throw new ClientToolError("INVALID_XLSX", runtimeT("xmlTools.errors.xlsx"));
}

async function inflate(data: Uint8Array<ArrayBuffer>, limit: number): Promise<Uint8Array<ArrayBuffer>> {
  let offset = 0;
  const compressed = new ReadableStream<Uint8Array<ArrayBuffer>>({
    pull(controller) {
      if (offset === data.length) {
        controller.close();
        return;
      }
      const end = Math.min(offset + 16_384, data.length);
      controller.enqueue(data.subarray(offset, end));
      offset = end;
    },
  });
  const reader = compressed.pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const result = new Uint8Array(limit);
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (size + value.length > limit) invalid();
      result.set(value, size);
      size += value.length;
    }
  } finally {
    await reader.cancel();
  }
  if (size !== limit) invalid();
  return result;
}

/** Rebuilds the ZIP from streamed entries with a hard output byte budget. */
export async function boundedWorkbook(file: File): Promise<Uint8Array<ArrayBuffer>> {
  if (file.size < 22 || file.size > XLSX_LIMIT) invalid();
  const input = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(input.buffer);
  let end = input.length - 22;
  const floor = Math.max(0, end - 65535);
  while (end >= floor && (view.getUint32(end, true) !== 0x06054b50 || end + 22 + view.getUint16(end + 20, true) !== input.length)) end--;
  if (end < floor || view.getUint16(end + 4, true) || view.getUint16(end + 6, true)) invalid();
  const count = view.getUint16(end + 10, true);
  const directory = view.getUint32(end + 16, true);
  if (count < 1 || count !== view.getUint16(end + 8, true) || count > 500 || directory + view.getUint32(end + 12, true) !== end) invalid();
  const JSZip = (await import("jszip")).default;
  const clean = new JSZip();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const names = new Set<string>();
  let total = 0;
  let cursor = directory;
  for (let i = 0; i < count; i++) {
    if (cursor + 46 > end || view.getUint32(cursor, true) !== 0x02014b50) invalid();
    const flags = view.getUint16(cursor + 8, true);
    const method = view.getUint16(cursor + 10, true);
    const compressed = view.getUint32(cursor + 20, true);
    const expanded = view.getUint32(cursor + 24, true);
    const nameSize = view.getUint16(cursor + 28, true);
    const extras = view.getUint16(cursor + 30, true) + view.getUint16(cursor + 32, true);
    const start = view.getUint32(cursor + 42, true);
    total += expanded;
    if (
      flags & 1 ||
      (method !== 0 && method !== 8) ||
      total > EXPANDED_LIMIT ||
      cursor + 46 + nameSize + extras > end ||
      start + 30 > directory ||
      view.getUint32(start, true) !== 0x04034b50
    )
      invalid();
    const name = decoder.decode(input.subarray(cursor + 46, cursor + 46 + nameSize));
    cursor += 46 + nameSize + extras;
    if (!/^[\w.\/[\]-]+$/.test(name) || name.startsWith("/") || name.split("/").includes("..") || names.has(name)) invalid();
    names.add(name);
    const dataStart = start + 30 + view.getUint16(start + 26, true) + view.getUint16(start + 28, true);
    if (dataStart + compressed > directory) invalid();
    if (name.endsWith("/")) continue;
    const data = input.slice(dataStart, dataStart + compressed);
    if (method === 0 && compressed !== expanded) invalid();
    const entry = method === 0 ? data : await inflate(data, expanded);
    // XLSX includes XML and relationships. Reject DTD markup before the workbook parser processes these entries.
    if (/\.(xml|rels)$/i.test(name) && /<!DOCTYPE\b|<!ENTITY\b/.test(decoder.decode(entry))) invalid();
    clean.file(name, entry);
  }
  if (cursor !== end || !names.has("[Content_Types].xml") || !names.has("xl/workbook.xml")) invalid();
  return new Uint8Array(await clean.generateAsync({ type: "uint8array", compression: "STORE" }));
}

export function invalidWorkbook(): never {
  return invalid();
}
