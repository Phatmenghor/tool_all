/* Magic-byte signature table and file type detection (offsets, wildcards, container refinement and text heuristics). */
import { bytesToLatin1 } from "./bytes";

export interface Signature {
  name: string;
  ext: string;
  mime: string;
  offset: number;
  /** Hex digits; `??` is a one-byte wildcard. */
  hex: string;
  /** weak = short or ambiguous magic number (confidence "medium"). */
  weak?: boolean;
  kind: "image" | "audio" | "video" | "document" | "archive" | "executable" | "font" | "database" | "text" | "other";
}

type Row = [name: string, ext: string, mime: string, kind: Signature["kind"], offset: number, hex: string, weak?: boolean];

const ROWS: Row[] = [
  ["PNG image", "png", "image/png", "image", 0, "89504E470D0A1A0A"],
  ["JPEG image", "jpg", "image/jpeg", "image", 0, "FFD8FF"],
  ["GIF image (87a)", "gif", "image/gif", "image", 0, "474946383761"],
  ["GIF image (89a)", "gif", "image/gif", "image", 0, "474946383961"],
  ["BMP image", "bmp", "image/bmp", "image", 0, "424D", true],
  ["ICO icon", "ico", "image/vnd.microsoft.icon", "image", 0, "00000100", true],
  ["CUR cursor", "cur", "image/x-icon", "image", 0, "00000200", true],
  ["TIFF image (little endian)", "tif", "image/tiff", "image", 0, "49492A00"],
  ["TIFF image (big endian)", "tif", "image/tiff", "image", 0, "4D4D002A"],
  ["Photoshop document", "psd", "image/vnd.adobe.photoshop", "image", 0, "38425053"],
  ["JPEG 2000", "jp2", "image/jp2", "image", 0, "0000000C6A5020200D0A870A"],
  ["JPEG XL (container)", "jxl", "image/jxl", "image", 0, "0000000C4A584C200D0A870A"],
  ["JPEG XL (codestream)", "jxl", "image/jxl", "image", 0, "FF0A", true],
  ["GIMP XCF image", "xcf", "image/x-xcf", "image", 0, "67696D702078636620"],
  ["Apple icon", "icns", "image/icns", "image", 0, "69636E73"],
  ["DirectDraw Surface", "dds", "image/vnd.ms-dds", "image", 0, "444453207C000000"],
  ["OpenEXR image", "exr", "image/x-exr", "image", 0, "762F3101"],
  ["Khronos KTX texture", "ktx", "image/ktx", "image", 0, "AB4B545820313120BB0D0A1A0A"],
  ["Radiance HDR image", "hdr", "image/vnd.radiance", "image", 0, "233F52414449414E43450A"],
  ["MP3 audio (ID3 tag)", "mp3", "audio/mpeg", "audio", 0, "494433"],
  ["MP3 audio (MPEG-1 Layer III frame)", "mp3", "audio/mpeg", "audio", 0, "FFFB", true],
  ["MP3 audio (MPEG-1 Layer III, CRC)", "mp3", "audio/mpeg", "audio", 0, "FFFA", true],
  ["MP3 audio (MPEG-2 Layer III frame)", "mp3", "audio/mpeg", "audio", 0, "FFF3", true],
  ["AAC audio (ADTS, MPEG-4)", "aac", "audio/aac", "audio", 0, "FFF1", true],
  ["AAC audio (ADTS, MPEG-2)", "aac", "audio/aac", "audio", 0, "FFF9", true],
  ["FLAC audio", "flac", "audio/flac", "audio", 0, "664C6143"],
  ["Ogg container", "ogg", "audio/ogg", "audio", 0, "4F676753"],
  ["MIDI audio", "mid", "audio/midi", "audio", 0, "4D546864"],
  ["AMR audio", "amr", "audio/amr", "audio", 0, "2321414D520A"],
  ["AIFF audio", "aiff", "audio/aiff", "audio", 0, "464F524D????????41494646"],
  ["Monkey's Audio", "ape", "audio/x-ape", "audio", 0, "4D414320"],
  ["Sun/NeXT audio", "au", "audio/basic", "audio", 0, "2E736E64"],
  ["Core Audio Format", "caf", "audio/x-caf", "audio", 0, "63616666"],
  ["Windows Media (ASF)", "wmv", "video/x-ms-asf", "video", 0, "3026B2758E66CF11A6D900AA0062CE6C"],
  ["Matroska / WebM (EBML)", "mkv", "video/x-matroska", "video", 0, "1A45DFA3"],
  ["Flash video", "flv", "video/x-flv", "video", 0, "464C5601"],
  ["MPEG program stream", "mpg", "video/mpeg", "video", 0, "000001BA"],
  ["MPEG video sequence", "mpg", "video/mpeg", "video", 0, "000001B3"],
  ["PDF document", "pdf", "application/pdf", "document", 0, "255044462D"],
  ["PostScript", "ps", "application/postscript", "document", 0, "25215053"],
  ["RTF document", "rtf", "application/rtf", "document", 0, "7B5C72746631"],
  ["OLE2 compound file (doc, xls, ppt, msi)", "doc", "application/x-ole-storage", "document", 0, "D0CF11E0A1B11AE1"],
  ["CHM help file", "chm", "application/vnd.ms-htmlhelp", "document", 0, "49545346"],
  ["DjVu document", "djvu", "image/vnd.djvu", "document", 0, "41542654464F524D"],
  ["MOBI e-book", "mobi", "application/x-mobipocket-ebook", "document", 60, "424F4F4B4D4F4249"],
  ["ZIP archive", "zip", "application/zip", "archive", 0, "504B0304"],
  ["ZIP archive (empty)", "zip", "application/zip", "archive", 0, "504B0506"],
  ["ZIP archive (spanned)", "zip", "application/zip", "archive", 0, "504B0708"],
  ["Gzip", "gz", "application/gzip", "archive", 0, "1F8B08"],
  ["Bzip2", "bz2", "application/x-bzip2", "archive", 0, "425A68"],
  ["XZ", "xz", "application/x-xz", "archive", 0, "FD377A585A00"],
  ["Zstandard", "zst", "application/zstd", "archive", 0, "28B52FFD"],
  ["7-Zip", "7z", "application/x-7z-compressed", "archive", 0, "377ABCAF271C"],
  ["RAR archive (v5)", "rar", "application/vnd.rar", "archive", 0, "526172211A070100"],
  ["RAR archive (v4)", "rar", "application/vnd.rar", "archive", 0, "526172211A0700"],
  ["TAR archive (ustar)", "tar", "application/x-tar", "archive", 257, "7573746172"],
  ["Unix ar archive (deb, lib)", "ar", "application/x-archive", "archive", 0, "213C617263683E0A"],
  ["CPIO archive (newc)", "cpio", "application/x-cpio", "archive", 0, "303730373031"],
  ["CPIO archive (odc)", "cpio", "application/x-cpio", "archive", 0, "303730373037"],
  ["LZ4 frame", "lz4", "application/x-lz4", "archive", 0, "04224D18"],
  ["Snappy framing", "sz", "application/x-snappy-framed", "archive", 0, "FF060000734E61507059"],
  ["lzip", "lz", "application/x-lzip", "archive", 0, "4C5A4950"],
  ["Microsoft Cabinet", "cab", "application/vnd.ms-cab-compressed", "archive", 0, "4D534346"],
  ["Unix compress (.Z)", "z", "application/x-compress", "archive", 0, "1F9D", true],
  ["RPM package", "rpm", "application/x-rpm", "archive", 0, "EDABEEDB"],
  ["XAR archive", "xar", "application/x-xar", "archive", 0, "78617221"],
  ["ISO 9660 image", "iso", "application/x-iso9660-image", "archive", 32769, "4344303031"],
  ["Apple property list (binary)", "plist", "application/x-bplist", "other", 0, "62706C6973743030"],
  ["Java KeyStore (JKS)", "jks", "application/x-java-keystore", "other", 0, "FEEDFEED"],
  ["ELF executable", "elf", "application/x-elf", "executable", 0, "7F454C46"],
  ["Mach-O 32-bit", "macho", "application/x-mach-binary", "executable", 0, "FEEDFACE"],
  ["Mach-O 64-bit", "macho", "application/x-mach-binary", "executable", 0, "FEEDFACF"],
  ["Mach-O 32-bit (reverse)", "macho", "application/x-mach-binary", "executable", 0, "CEFAEDFE"],
  ["Mach-O 64-bit (reverse)", "macho", "application/x-mach-binary", "executable", 0, "CFFAEDFE"],
  ["Windows PE/DOS executable", "exe", "application/vnd.microsoft.portable-executable", "executable", 0, "4D5A", true],
  ["WebAssembly module", "wasm", "application/wasm", "executable", 0, "0061736D"],
  ["Dalvik executable", "dex", "application/vnd.android.dex", "executable", 0, "6465780A??????00"],
  ["Lua bytecode", "luac", "application/x-lua-bytecode", "executable", 0, "1B4C7561"],
  ["Windows shortcut", "lnk", "application/x-ms-shortcut", "executable", 0, "4C0000000114020000000000C000000000000046"],
  ["Adobe Flash (SWF)", "swf", "application/x-shockwave-flash", "other", 0, "465753"],
  ["Adobe Flash (SWF, zlib)", "swf", "application/x-shockwave-flash", "other", 0, "435753"],
  ["WOFF font", "woff", "font/woff", "font", 0, "774F4646"],
  ["WOFF2 font", "woff2", "font/woff2", "font", 0, "774F4632"],
  ["TrueType font", "ttf", "font/ttf", "font", 0, "0001000000", true],
  ["OpenType font (CFF)", "otf", "font/otf", "font", 0, "4F54544F00"],
  ["TrueType collection", "ttc", "font/collection", "font", 0, "74746366"],
  ["Embedded OpenType", "eot", "application/vnd.ms-fontobject", "font", 34, "4C50", true],
  ["SQLite database", "sqlite", "application/vnd.sqlite3", "database", 0, "53514C69746520666F726D6174203300"],
  ["Microsoft Access (Jet)", "mdb", "application/x-msaccess", "database", 0, "000100005374616E64617264204A6574"],
  ["KeePass database", "kdbx", "application/x-keepass2", "database", 0, "03D9A29A67FB4BB5"],
  ["Apache Parquet", "parquet", "application/vnd.apache.parquet", "database", 0, "50415231"],
  ["pcap capture", "pcap", "application/vnd.tcpdump.pcap", "other", 0, "D4C3B2A1"],
  ["pcap capture (big endian)", "pcap", "application/vnd.tcpdump.pcap", "other", 0, "A1B2C3D4"],
  ["pcapng capture", "pcapng", "application/x-pcapng", "other", 0, "0A0D0D0A", true],
  ["PEM text (BEGIN block)", "pem", "application/x-pem-file", "text", 0, "2D2D2D2D2D424547494E20"],
  ["PGP armored text", "asc", "application/pgp-encrypted", "text", 0, "2D2D2D2D2D424547494E20504750"],
  ["DER SEQUENCE (ASN.1, long form)", "der", "application/x-x509-ca-cert", "other", 0, "3082", true],
  ["Torrent file (bencode)", "torrent", "application/x-bittorrent", "other", 0, "64383A616E6E6F756E6365"],
  ["Git packfile", "pack", "application/x-git-pack", "other", 0, "5041434B"],
  ["UTF-8 BOM text", "txt", "text/plain", "text", 0, "EFBBBF", true],
  ["UTF-16 LE BOM text", "txt", "text/plain", "text", 0, "FFFE", true],
  ["UTF-16 BE BOM text", "txt", "text/plain", "text", 0, "FEFF", true],
  ["Shell script (shebang)", "sh", "text/x-shellscript", "text", 0, "2321"],
];

export const SIGNATURES: readonly Signature[] = ROWS.map(([name, ext, mime, kind, offset, hex, weak]) => ({
  name,
  ext,
  mime,
  kind,
  offset,
  hex,
  weak,
}));

function matchAt(b: Uint8Array, offset: number, hex: string): boolean {
  const n = hex.length / 2;
  if (offset + n > b.length) return false;
  for (let i = 0; i < n; i++) {
    const h = hex.slice(2 * i, 2 * i + 2);
    if (h !== "??" && b[offset + i] !== parseInt(h, 16)) return false;
  }
  return true;
}

const ascii = (b: Uint8Array, from: number, len: number): string => bytesToLatin1(b.subarray(from, from + len));

export interface TypeMatch {
  name: string;
  ext: string;
  mime: string;
  kind: Signature["kind"];
  offset: number;
  magicHex: string;
  confidence: "high" | "medium" | "low";
  note: string;
}

const FTYP: Record<string, [string, string, string, Signature["kind"]]> = {
  isom: ["MP4 video", "mp4", "video/mp4", "video"],
  iso2: ["MP4 video", "mp4", "video/mp4", "video"],
  mp41: ["MP4 video", "mp4", "video/mp4", "video"],
  mp42: ["MP4 video", "mp4", "video/mp4", "video"],
  avc1: ["MP4 video (AVC)", "mp4", "video/mp4", "video"],
  dash: ["MP4 DASH video", "mp4", "video/mp4", "video"],
  "qt  ": ["QuickTime movie", "mov", "video/quicktime", "video"],
  "M4A ": ["M4A audio", "m4a", "audio/mp4", "audio"],
  "M4B ": ["M4B audiobook", "m4b", "audio/mp4", "audio"],
  "M4V ": ["M4V video", "m4v", "video/x-m4v", "video"],
  "3gp4": ["3GPP video", "3gp", "video/3gpp", "video"],
  "3gp5": ["3GPP video", "3gp", "video/3gpp", "video"],
  "3g2a": ["3GPP2 video", "3g2", "video/3gpp2", "video"],
  heic: ["HEIC image", "heic", "image/heic", "image"],
  heix: ["HEIC image", "heic", "image/heic", "image"],
  mif1: ["HEIF image", "heif", "image/heif", "image"],
  msf1: ["HEIF sequence", "heif", "image/heif-sequence", "image"],
  avif: ["AVIF image", "avif", "image/avif", "image"],
  avis: ["AVIF sequence", "avif", "image/avif-sequence", "image"],
  crx_: ["Canon RAW (CR3)", "cr3", "image/x-canon-cr3", "image"],
  "F4V ": ["Flash MP4 video", "f4v", "video/mp4", "video"],
};

function refineRiff(b: Uint8Array): TypeMatch | null {
  const sub = ascii(b, 8, 4);
  const map: Record<string, [string, string, string, Signature["kind"]]> = {
    WAVE: ["WAV audio", "wav", "audio/wav", "audio"],
    WEBP: ["WebP image", "webp", "image/webp", "image"],
    "AVI ": ["AVI video", "avi", "video/x-msvideo", "video"],
    ACON: ["Animated cursor", "ani", "application/x-navi-animation", "image"],
    CDDA: ["CD audio track", "cda", "application/x-cdf", "audio"],
  };
  const hit = map[sub];
  const [name, ext, mime, kind] = hit ?? [`RIFF container (${sub.trim() || "unknown"})`, "riff", "application/x-riff", "other" as const];
  return { name, ext, mime, kind, offset: 0, magicHex: "52494646", confidence: hit ? "high" : "medium", note: `RIFF form type "${sub}"` };
}

function refineZip(b: Uint8Array): { name: string; ext: string; mime: string; note: string } {
  const head = bytesToLatin1(b.subarray(0, Math.min(b.length, 65536)));
  const tail = b.length > 65536 ? bytesToLatin1(b.subarray(Math.max(65536, b.length - 65536))) : "";
  const hay = head + "\n" + tail;
  const has = (s: string) => hay.includes(s);
  if (head.startsWith("PK\x03\x04") && ascii(b, 30, 8) === "mimetype") {
    const mt = head.slice(38, 38 + 80);
    if (mt.startsWith("application/epub+zip"))
      return { name: "EPUB e-book", ext: "epub", mime: "application/epub+zip", note: "mimetype entry" };
    if (mt.startsWith("application/vnd.oasis.opendocument.text"))
      return { name: "OpenDocument text", ext: "odt", mime: "application/vnd.oasis.opendocument.text", note: "mimetype entry" };
    if (mt.startsWith("application/vnd.oasis.opendocument.spreadsheet"))
      return {
        name: "OpenDocument spreadsheet",
        ext: "ods",
        mime: "application/vnd.oasis.opendocument.spreadsheet",
        note: "mimetype entry",
      };
    if (mt.startsWith("application/vnd.oasis.opendocument.presentation"))
      return {
        name: "OpenDocument presentation",
        ext: "odp",
        mime: "application/vnd.oasis.opendocument.presentation",
        note: "mimetype entry",
      };
  }
  if (has("word/document.xml") || has("word/_rels"))
    return {
      name: "Word document (OOXML)",
      ext: "docx",
      mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      note: "contains word/",
    };
  if (has("xl/workbook.xml") || has("xl/_rels"))
    return {
      name: "Excel workbook (OOXML)",
      ext: "xlsx",
      mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      note: "contains xl/",
    };
  if (has("ppt/presentation.xml") || has("ppt/_rels"))
    return {
      name: "PowerPoint presentation (OOXML)",
      ext: "pptx",
      mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      note: "contains ppt/",
    };
  if (has("AndroidManifest.xml") && has("classes.dex"))
    return { name: "Android package", ext: "apk", mime: "application/vnd.android.package-archive", note: "contains AndroidManifest.xml" };
  if (has("META-INF/MANIFEST.MF"))
    return { name: "Java archive", ext: "jar", mime: "application/java-archive", note: "contains META-INF/MANIFEST.MF" };
  if (has("[Content_Types].xml"))
    return { name: "Open Packaging Convention file", ext: "zip", mime: "application/zip", note: "contains [Content_Types].xml" };
  return { name: "ZIP archive", ext: "zip", mime: "application/zip", note: "plain ZIP (no known container markers)" };
}

function refineEbml(b: Uint8Array): { ext: string; mime: string; name: string } {
  const s = bytesToLatin1(b.subarray(0, Math.min(b.length, 64)));
  return s.includes("webm")
    ? { ext: "webm", mime: "video/webm", name: "WebM video" }
    : { ext: "mkv", mime: "video/x-matroska", name: "Matroska video" };
}

function refineOgg(b: Uint8Array): { ext: string; mime: string; name: string } {
  const s = bytesToLatin1(b.subarray(0, Math.min(b.length, 128)));
  if (s.includes("OpusHead")) return { ext: "opus", mime: "audio/ogg", name: "Ogg Opus audio" };
  if (s.includes("\x01vorbis")) return { ext: "ogg", mime: "audio/ogg", name: "Ogg Vorbis audio" };
  if (s.includes("\x80theora")) return { ext: "ogv", mime: "video/ogg", name: "Ogg Theora video" };
  if (s.includes("FLAC")) return { ext: "oga", mime: "audio/ogg", name: "Ogg FLAC audio" };
  return { ext: "ogg", mime: "application/ogg", name: "Ogg container" };
}

function looksLikeText(b: Uint8Array): boolean {
  const n = Math.min(b.length, 4096);
  if (n === 0) return false;
  for (let i = 0; i < n; i++) if (b[i] === 0 || (b[i] < 9 && b[i] !== 0) || (b[i] > 13 && b[i] < 32 && b[i] !== 27)) return false;
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(b.subarray(0, n < b.length ? n - 3 : n));
    return true;
  } catch {
    return false;
  }
}

function textKind(b: Uint8Array): TypeMatch {
  const text = new TextDecoder()
    .decode(b.subarray(0, Math.min(b.length, 2048)))
    .replace(/^\uFEFF/, "")
    .trimStart();
  const mk = (name: string, ext: string, mime: string, note: string, confidence: TypeMatch["confidence"] = "medium"): TypeMatch => ({
    name,
    ext,
    mime,
    kind: "text",
    offset: 0,
    magicHex: "",
    confidence,
    note,
  });
  if (/^<\?xml[\s\S]*<svg[\s>]/i.test(text) || /^<svg[\s>]/i.test(text))
    return mk("SVG image", "svg", "image/svg+xml", "starts with <svg>");
  if (/^<\?xml/i.test(text)) return mk("XML document", "xml", "application/xml", "starts with <?xml");
  if (/^<!doctype html|^<html[\s>]/i.test(text)) return mk("HTML document", "html", "text/html", "starts with a doctype or <html>");
  if (/^%PDF-/.test(text)) return mk("PDF document", "pdf", "application/pdf", "PDF header");
  if (/^[{[]/.test(text)) {
    const full = b.length <= 1 << 20 ? new TextDecoder().decode(b) : "";
    if (full) {
      try {
        JSON.parse(full);
        return mk("JSON document", "json", "application/json", "parses as JSON", "high");
      } catch {
        /* fall through */
      }
    }
    return mk("JSON-like text", "json", "application/json", "starts with { or [ (not fully parsed)", "low");
  }
  if (/^(---\s*$|[\w-]+:\s)/m.test(text.slice(0, 200)) && !/[{}]/.test(text.slice(0, 40)))
    return mk("YAML-like text", "yaml", "application/yaml", "key: value lines", "low");
  if (/^\s*(@import|[.#]?[\w-]+\s*\{)/.test(text)) return mk("CSS-like text", "css", "text/css", "selector block", "low");
  return mk("Plain text", "txt", "text/plain", "valid UTF-8 without control characters", "low");
}

/** Detects the file type of `b`: every signature that matches (strongest first) plus container/text refinements. */
export function detectFileType(b: Uint8Array): { best: TypeMatch | null; all: TypeMatch[] } {
  const all: TypeMatch[] = [];
  for (const s of SIGNATURES) {
    if (!matchAt(b, s.offset, s.hex)) continue;
    const m: TypeMatch = {
      name: s.name,
      ext: s.ext,
      mime: s.mime,
      kind: s.kind,
      offset: s.offset,
      magicHex: s.hex,
      confidence: s.weak ? "medium" : "high",
      note: "magic number",
    };
    all.push(m);
  }
  if (matchAt(b, 0, "52494646")) all.unshift(refineRiff(b)!);
  if (matchAt(b, 4, "66747970")) {
    const brand = ascii(b, 8, 4);
    const f = FTYP[brand];
    all.unshift({
      name: f ? f[0] : `ISO base media file (brand "${brand}")`,
      ext: f ? f[1] : "mp4",
      mime: f ? f[2] : "video/mp4",
      kind: f ? f[3] : "video",
      offset: 4,
      magicHex: "66747970",
      confidence: f ? "high" : "medium",
      note: `ftyp brand "${brand}"`,
    });
  }
  if (matchAt(b, 0, "CAFEBABE")) {
    const v = ((b[4] << 24) | (b[5] << 16) | (b[6] << 8) | b[7]) >>> 0;
    all.unshift(
      v >= 45
        ? {
            name: "Java class file",
            ext: "class",
            mime: "application/java-vm",
            kind: "executable",
            offset: 0,
            magicHex: "CAFEBABE",
            confidence: "high",
            note: `class file version ${v & 0xffff}`,
          }
        : {
            name: "Mach-O universal binary",
            ext: "macho",
            mime: "application/x-mach-binary",
            kind: "executable",
            offset: 0,
            magicHex: "CAFEBABE",
            confidence: "high",
            note: `${v} architectures`,
          },
    );
  }
  for (const m of all) {
    if (m.ext === "zip" && m.offset === 0 && matchAt(b, 0, "504B0304")) {
      const r = refineZip(b);
      Object.assign(m, { name: r.name, ext: r.ext, mime: r.mime, note: r.note });
    } else if (m.name === "Matroska / WebM (EBML)") Object.assign(m, refineEbml(b), { note: "EBML DocType" });
    else if (m.name === "Ogg container") Object.assign(m, refineOgg(b), { note: "first Ogg page codec header" });
    else if (m.name === "Adobe Flash (SWF)" && b.length > 3 && b[3] > 40) m.confidence = "low";
  }
  const rank = { high: 3, medium: 2, low: 1 } as const;
  all.sort((a, c) => rank[c.confidence] - rank[a.confidence] || c.magicHex.length - a.magicHex.length);
  const unique = all.filter((m, i) => all.findIndex((x) => x.ext === m.ext && x.name === m.name) === i);
  if (unique.length === 0 && looksLikeText(b)) unique.push(textKind(b));
  if (unique.length > 0 && unique[0].kind === "text" && unique[0].name.includes("BOM") && looksLikeText(b.subarray(3))) {
    const t = textKind(b.subarray(3));
    if (t.name !== "Plain text") unique.unshift(t);
  }
  return { best: unique[0] ?? null, all: unique };
}

const EXT_ALIASES: Record<string, string[]> = {
  jpg: ["jpg", "jpeg", "jpe", "jfif"],
  tif: ["tif", "tiff"],
  mid: ["mid", "midi"],
  mpg: ["mpg", "mpeg", "m2v"],
  html: ["html", "htm", "xhtml"],
  txt: ["txt", "text", "log", "md", "csv", "ini", "cfg", "conf"],
  xml: ["xml", "xsl", "xslt", "xsd", "rss", "atom", "plist", "svg"],
  json: ["json", "map", "geojson", "jsonld"],
  mp4: ["mp4", "m4v", "m4a", "f4v", "mov"],
  ogg: ["ogg", "oga", "ogv", "opus", "spx"],
  gz: ["gz", "tgz", "svgz"],
  doc: ["doc", "xls", "ppt", "msi", "msg"],
  zip: [
    "zip",
    "jar",
    "docx",
    "xlsx",
    "pptx",
    "apk",
    "epub",
    "odt",
    "ods",
    "odp",
    "war",
    "ear",
    "aar",
    "xpi",
    "vsix",
    "nupkg",
    "whl",
    "ipa",
  ],
  mkv: ["mkv", "webm", "mka"],
  macho: ["dylib", "o", "bundle"],
  exe: ["exe", "dll", "sys", "scr", "ocx", "efi", "cpl"],
  ttf: ["ttf", "otf"],
  pem: ["pem", "crt", "cer", "key", "pub", "csr"],
  sh: ["sh", "bash", "zsh", "command"],
  tar: ["tar", "tgz"],
  riff: ["wav", "avi", "webp"],
};

/** True when a declared extension is plausible for the detected type (including container formats). */
export function extensionMatches(declared: string, m: TypeMatch): boolean {
  const d = declared.toLowerCase().replace(/^\./, "");
  if (!d) return true;
  if (d === m.ext) return true;
  for (const [key, list] of Object.entries(EXT_ALIASES)) if ((key === m.ext || list.includes(m.ext)) && list.includes(d)) return true;
  if (
    m.kind === "text" &&
    ["txt", "md", "csv", "log", "yaml", "yml", "json", "xml", "html", "css", "js", "ts", "sh", "ini", "conf", "pem", "svg", "tsv"].includes(
      d,
    )
  )
    return true;
  return false;
}

export const extensionOf = (name: string): string => {
  const i = name.lastIndexOf(".");
  return i > 0 && i < name.length - 1 ? name.slice(i + 1).toLowerCase() : "";
};
