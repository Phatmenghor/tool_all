/* Shared helpers of the file and media tools: reading files or text blobs, expected-type checks and tiny sample files. */
import type { ClientToolInput } from "@/tools/types";
import { Opts } from "../../shared/opts";
import type { EngineResult } from "../../shared/report";
import { formatSize, LIMITS } from "../core/bytes";
import { ERR, fail, pick, type Pair } from "../core/errors";
import { b64Decode, dataUriBytes, hexDecode, MAX_TEXT_CHARS, parseDataUri } from "../core/filebytes";
import { detectFileType, extensionOf, SIGNATURES, type TypeMatch } from "../core/filesig";
import { inputOpt, sel, type EncOption, type EncTool } from "../core/spec";

/** A text tool whose input may be a very large Base64 / hex / data URI string (up to MAX_TEXT_CHARS characters). */
export function bigTextTool(
  meta: Omit<EncTool, "run" | "options"> & { options?: readonly EncOption[] },
  run: (text: string, opts: Opts, input: ClientToolInput) => EngineResult | Promise<EngineResult>,
): EncTool {
  const { options = [], ...rest } = meta;
  return {
    ...rest,
    options: [{ ...inputOpt, required: true }, ...options],
    run: (input) => {
      const raw = input.text || (typeof input.options.input === "string" ? input.options.input : "");
      if (raw.length > MAX_TEXT_CHARS)
        fail("INPUT_TOO_LARGE", ERR.tooLarge, { limit: `${MAX_TEXT_CHARS.toLocaleString("en-US")} characters` });
      if (raw.trim() === "") fail("EMPTY_INPUT", ERR.empty);
      return run(raw, new Opts(input.options), input);
    },
  };
}

export const SAMPLE = {
  png: "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFElEQVR4nGP4z8DAAMIM////ZwAAHu8E/KPItPcAAAAASUVORK5CYII=",
  pdf: "JVBERi0xLjQKMSAwIG9iajw8L1R5cGUvQ2F0YWxvZy9QYWdlcyAyIDAgUj4+ZW5kb2JqCjIgMCBvYmo8PC9UeXBlL1BhZ2VzL0tpZHNbXS9Db3VudCAwPj5lbmRvYmoKdHJhaWxlcjw8L1Jvb3QgMSAwIFI+PgolJUVPRgo=",
  wav: "UklGRiwAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQgAAACAoMCggGBAYA==",
  mp4: "AAAAGGZ0eXBpc29tAAACAGlzb21pc28y",
  ttf: "AAEAAAAAAAAAAAAAAAAAAA==",
  svg: "PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxNiIgaGVpZ2h0PSIxNiI+PGNpcmNsZSBjeD0iOCIgY3k9IjgiIHI9IjYiIGZpbGw9IiMyNTYzZWIiLz48L3N2Zz4=",
  txt: "aGVsbG8gZW5jb2Rpbmc=",
  gz: "H4sIAAAAAAAC/8tIzcnJV8hAJwHjUT2NFwAAAA==",
} as const;

export type Kind = "file" | "image" | "pdf" | "audio" | "video" | "svg" | "font";

interface KindSpec {
  accept: string[];
  ext: string;
  mime: string;
  label: Pair;
  /** True when the detected type matches what the tool expects. */
  ok: (bytes: Uint8Array, det: TypeMatch | null) => boolean;
}

const looksSvg = (b: Uint8Array): boolean => {
  const head = b.subarray(0, Math.min(b.length, 4096));
  return !head.includes(0) && /<svg[\s>]/i.test(new TextDecoder().decode(head));
};

export const KINDS: Record<Kind, KindSpec> = {
  file: { accept: ["*"], ext: "bin", mime: "application/octet-stream", label: ["file", "ឯកសារ"], ok: () => true },
  image: {
    accept: ["image/*", ".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".ico", ".tif", ".tiff", ".avif", ".heic", ".svg"],
    ext: "png",
    mime: "image/png",
    label: ["image", "រូបភាព"],
    ok: (b, d) => d?.kind === "image" || looksSvg(b),
  },
  pdf: {
    accept: ["application/pdf", ".pdf"],
    ext: "pdf",
    mime: "application/pdf",
    label: ["PDF", "PDF"],
    ok: (b) => b.length >= 5 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46,
  },
  audio: {
    accept: ["audio/*", ".mp3", ".wav", ".ogg", ".opus", ".flac", ".m4a", ".aac", ".mid", ".amr", ".aiff", ".webm"],
    ext: "mp3",
    mime: "audio/mpeg",
    label: ["audio", "សំឡេង"],
    ok: (_b, d) => d?.kind === "audio" || ["webm", "mkv", "mp4", "ogg", "opus", "oga"].includes(d?.ext ?? ""),
  },
  video: {
    accept: ["video/*", ".mp4", ".webm", ".mkv", ".mov", ".avi", ".flv", ".mpg", ".mpeg", ".m4v", ".3gp", ".ogv"],
    ext: "mp4",
    mime: "video/mp4",
    label: ["video", "វីដេអូ"],
    ok: (_b, d) => d?.kind === "video" || ["ogv", "webm", "mkv"].includes(d?.ext ?? ""),
  },
  svg: { accept: ["image/svg+xml", ".svg"], ext: "svg", mime: "image/svg+xml", label: ["SVG", "SVG"], ok: (b) => looksSvg(b) },
  font: {
    accept: ["font/*", ".ttf", ".otf", ".woff", ".woff2", ".ttc", ".eot"],
    ext: "ttf",
    mime: "font/ttf",
    label: ["font", "ពុម្ពអក្សរ"],
    ok: (_b, d) => d?.kind === "font",
  },
};

const MIME_TO_EXT = new Map(SIGNATURES.map((s) => [s.mime, s.ext]));
export const extForMime = (mime: string): string | undefined => (mime === "image/svg+xml" ? "svg" : MIME_TO_EXT.get(mime));

export interface Typed {
  det: TypeMatch | null;
  ext: string;
  mime: string;
  typeName: string;
  matches: boolean;
  warning: string;
}

/** Detects the real type of bytes and compares it with what the tool expects; returns the extension and MIME to use. */
export function typeInfo(bytes: Uint8Array, kind: Kind, declaredMime = ""): Typed {
  const spec = KINDS[kind];
  const det = detectFileType(bytes).best;
  const matches = spec.ok(bytes, det);
  let ext = det?.ext ?? "";
  let mime = det?.mime ?? "";
  if (kind === "svg" && matches) [ext, mime] = ["svg", "image/svg+xml"];
  else if (kind === "image" && matches && !det?.mime?.startsWith("image/")) [ext, mime] = ["svg", "image/svg+xml"];
  if (!ext && declaredMime) {
    ext = extForMime(declaredMime) ?? "";
    mime = declaredMime;
  }
  if (!ext) [ext, mime] = matches && kind !== "file" ? [spec.ext, spec.mime] : ["bin", "application/octet-stream"];
  let warning = "";
  if (!matches) {
    const found = det ? `${det.name} (${det.mime})` : pick(["no known file signature", "រកមិនឃើញ file signature ដែលស្គាល់"]);
    warning = pick([`The data does not look like ${spec.label[0]}: detected ${found}.`, `ទិន្នន័យមិនមែនជា${spec.label[1]}ទេ៖ រកឃើញ ${found}។`]);
    if (kind === "pdf") warning += pick([' A PDF must start with "%PDF".', ' PDF ត្រូវចាប់ផ្តើមដោយ "%PDF"។']);
  }
  return { det, ext, mime, typeName: det?.name ?? "", matches, warning };
}

export const formatOpts = {
  inputFormat: (): EncOption =>
    sel("inputFormat", ["auto", "hex", "base64", "data-uri"], "auto", [
      "How a pasted input is read: auto-detect, hex digits, Base64 or a data: URI. Ignored when a file is chosen.",
      "របៀបអានទិន្នន័យដែលបានបិទភ្ជាប់៖ ស្វ័យប្រវត្តិ ខ្ទង់ hex Base64 ឬ data: URI។ មិនប្រើនៅពេលជ្រើសឯកសារ។",
    ]),
};

/** Reads bytes from a chosen file, or from hex / Base64 / data URI text. */
export async function readBlob(
  input: ClientToolInput,
  opts: Opts,
  fmtName = "inputFormat",
): Promise<{ bytes: Uint8Array; name: string; declaredMime: string; source: string }> {
  const file = input.files?.[0];
  if (file) {
    if (file.size > LIMITS.fileBytes) fail("INPUT_TOO_LARGE", ERR.tooLarge, { limit: formatSize(LIMITS.fileBytes) });
    return { bytes: new Uint8Array(await file.arrayBuffer()), name: file.name, declaredMime: file.type, source: "file" };
  }
  const raw = (input.text || (typeof input.options.input === "string" ? input.options.input : "")).trim();
  if (!raw)
    return fail("EMPTY_INPUT", ["Choose a file or paste hex / Base64 / a data URI.", "សូមជ្រើសឯកសារ ឬបិទភ្ជាប់ hex / Base64 / data URI។"]);
  if (raw.length > MAX_TEXT_CHARS) fail("INPUT_TOO_LARGE", ERR.tooLarge, { limit: `${MAX_TEXT_CHARS.toLocaleString("en-US")} characters` });
  const choice = opts.choice(fmtName, ["auto", "hex", "base64", "data-uri"] as const, "auto");
  const digits = raw.replace(/0x|\\x|[\s,:;]/gi, "");
  // Explicit prefixes and byte separators also disambiguate digit-only hex from Base64.
  const looksHex = digits.length % 2 === 0 && /^[0-9a-f]+$/i.test(digits) && (/[a-f]/i.test(digits) || /0x|\\x|[,:;]/i.test(raw));
  const fmt = choice !== "auto" ? choice : /^data:/i.test(raw) ? "data-uri" : looksHex ? "hex" : "base64";
  if (fmt === "hex") return { bytes: hexDecode(raw), name: "", declaredMime: "", source: "hex" };
  if (fmt === "data-uri") {
    const u = parseDataUri(raw);
    const bytes = dataUriBytes(u);
    if (!bytes)
      return fail("BAD_DATA_URI", ERR.badInput, { detail: u.issues.find((i) => i.level === "error")?.message ?? "invalid data URI" });
    return { bytes, name: "", declaredMime: u.mediaType, source: "data-uri" };
  }
  return { bytes: b64Decode(raw), name: "", declaredMime: "", source: "base64" };
}

export { extensionOf };
