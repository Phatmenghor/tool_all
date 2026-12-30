/* All 28 File & Archive Tools (100% browser-side, port of file_archive / file_tabular / file_inspect / file_utils). */
import category from "../specs/file-archive-tools.json";
import { FileOut, TextOut } from "../shared/report";
import { asciiName, asciiStem, needInputs } from "../shared/tabular";
import { xErr, xkitEngine } from "../shared/xkit";
import {
  buildTarGzBytes,
  buildZipBytes,
  cleanSegment,
  findArchiveMember,
  gzipBytes,
  humanSize,
  inflateGzipBytes,
  inspectZipCentralDir,
  MAX_ENTRIES,
  MAX_RATIO,
  MAX_UNCOMPRESSED,
  membersSummary,
  ratioText,
  readTarMembers,
  readZipMembers,
  safeMime,
  smartFileOrText,
  uniqueMemberName,
  type ArchiveMember,
} from "./common";
import { archiveLabel, localizeEngines } from "./kh";
import { ARCHIVE_INSPECT_HANDLERS } from "./inspect";
import { ARCHIVE_TABULAR_HANDLERS } from "./tabular";
import { runtimeT } from "@/i18n/runtime";

const ANY = "*" as const;
const ZIP_MIME = "application/zip";
const TGZ_MIME = "application/gzip";
const METHODS: Record<number, string> = { 0: "stored", 8: "deflated", 12: "bzip2", 14: "lzma" };

function archiveName(raw: unknown, def: string, suffixes: string[]): string {
  let s = String(raw ?? def).trim() || def;
  const low = s.toLowerCase();
  for (const suf of suffixes) {
    if (low.endsWith(suf)) {
      s = s.slice(0, -suf.length);
      break;
    }
  }
  return asciiName(s, def, 80);
}

function membersFromUploads(files: Array<{ name: string; bytes: Uint8Array }>, preserveUnicode = false): ArchiveMember[] {
  const members: ArchiveMember[] = [];
  const used = new Set<string>();
  let total = 0;
  for (const f of files) {
    total += f.bytes.length;
    if (total > MAX_UNCOMPRESSED) {
      throw xErr("ARCHIVE_TOO_LARGE", runtimeT("engineErrors.archive.theFilesAddUpTo", { MAX_UNCOMPRESSED: MAX_UNCOMPRESSED / 1048576 }));
    }
    const base = cleanSegment((f.name || "file").replace(/\\/g, "/").split("/").pop() || "file", preserveUnicode);
    members.push({ name: uniqueMemberName(base, used), data: f.bytes });
  }
  return members;
}

async function extractHelper(
  members: ArchiveMember[],
  p: Record<string, unknown>,
  sourceName: string,
  level: number,
  preserveUnicode = false,
): Promise<FileOut | TextOut> {
  const entry = String(p.entry ?? "").trim();
  if (entry) {
    const m = findArchiveMember(members, entry, preserveUnicode);
    const fname = asciiName(m.name.split("/").pop() || "file", "file");
    const data = m.data ?? new Uint8Array(0);
    return smartFileOrText(data, fname, safeMime(fname), { files: 1, bytes: data.length });
  }
  if (!members.some((m) => m.data !== null)) {
    throw xErr("ARCHIVE_EMPTY", runtimeT("engineErrors.archive.thisArchiveHasNoFiles"));
  }
  const out = await buildZipBytes(members, level);
  const meta = { ...membersSummary(members), sizeAfter: out.length };
  return new FileOut(new Blob([out.slice().buffer], { type: ZIP_MIME }), `${asciiStem(sourceName, "archive")}-extracted.zip`, meta);
}

export const ARCHIVE_ENGINES = localizeEngines(
  xkitEngine(category, {
    "create-zip-archive": async (p, files) => {
      const up = await needInputs(files, 1, 50, ANY, archiveLabel("Files to zip"));
      const members = membersFromUploads(up, true);
      const lvl = Number(p.level ?? 6);
      const out = await buildZipBytes(members, lvl);
      const name = archiveName(p.archiveName, "archive", [".zip"]);
      const meta = {
        ...membersSummary(members),
        sizeAfter: out.length,
        note: "File dates are not stored, so the same files always give the same ZIP.",
      };
      return new FileOut(new Blob([out.slice().buffer], { type: ZIP_MIME }), `${name}.zip`, meta);
    },

    "extract-zip-archive": async (p, files) => {
      const up = await needInputs(files, 1, 1, [".zip"], archiveLabel("ZIP file"));
      const members = await readZipMembers(up[0].bytes, p.skipJunk !== false);
      return extractHelper(members, p, up[0].name, Number(p.level ?? 6), true);
    },

    "zip-inspector": async (p, files) => {
      const up = await needInputs(files, 1, 1, [".zip"], archiveLabel("ZIP file"));
      const show = Math.max(1, Math.min(MAX_ENTRIES, Math.floor(Number(p.showEntries ?? 200))));
      const { entries, comment } = inspectZipCentralDir(up[0].bytes);
      const rows: Array<Record<string, unknown>> = [];
      const problems: string[] = [];
      let folders = 0,
        encrypted = 0,
        totalUnpacked = 0;
      for (const e of entries) {
        let kind = e.isDir ? "folder" : "file";
        if (e.problem?.includes("symbolic link")) kind = "link";
        else if (e.problem?.includes("special file")) kind = "special";
        if (e.isDir) folders++;
        if (e.flagBits & 0x1) encrypted++;
        totalUnpacked += e.fileSize;
        if (e.problem && !e.problem.includes("password")) problems.push(`${e.filename.slice(0, 80)}: ${e.problem}`);
        if (rows.length < show) {
          const [yr, mo, dy, hr, mn] = e.dateTime;
          const pad2 = (n: number) => String(n).padStart(2, "0");
          const row: Record<string, unknown> = {
            path: e.filename.slice(0, 200),
            type: kind,
            bytes: e.fileSize,
            packed: e.compressSize,
            ratio: e.fileSize ? ratioText(e.fileSize, e.compressSize) : 0,
            modified: `${String(yr).padStart(4, "0")}-${pad2(mo)}-${pad2(dy)} ${pad2(hr)}:${pad2(mn)}`,
            method: METHODS[e.compressType] ?? `method ${e.compressType}`,
            encrypted: Boolean(e.flagBits & 0x1),
            crc32: e.crc32.toString(16).padStart(8, "0"),
          };
          if (e.problem) row.problem = e.problem;
          rows.push(row);
        }
      }
      const reasons = problems.slice(0, 5);
      if (entries.length > MAX_ENTRIES)
        reasons.push(`It has ${entries.length.toLocaleString("en-US")} entries (more than ${MAX_ENTRIES.toLocaleString("en-US")}).`);
      if (totalUnpacked > MAX_UNCOMPRESSED)
        reasons.push(`It expands to ${humanSize(totalUnpacked)} (more than ${MAX_UNCOMPRESSED / 1048576} MB).`);
      if (totalUnpacked > 10 * 1024 * 1024 && totalUnpacked / Math.max(up[0].bytes.length, 1) > MAX_RATIO) {
        reasons.push("It expands far more than a normal file would (ZIP bomb).");
      }
      if (problems.length > 5) reasons.push(`...and ${problems.length - 5} more unsafe entries.`);
      const report = {
        file: asciiName(up[0].name),
        verdict: reasons.length ? `Do not extract: ${reasons.join(" ")}` : "Safe to extract",
        safe: reasons.length === 0,
        entries: entries.length,
        files: entries.length - folders,
        folders,
        sizeBytes: up[0].bytes.length,
        uncompressedBytes: totalUnpacked,
        uncompressedHuman: humanSize(totalUnpacked),
        ratio: ratioText(totalUnpacked, up[0].bytes.length),
        passwordProtectedEntries: encrypted,
        comment,
        listed: rows.length,
        truncated: entries.length > rows.length,
        list: rows,
      };
      return new TextOut(JSON.stringify(report, null, 2), `${asciiStem(up[0].name, "archive")}-contents.json`, "application/json", {
        entries: report.entries,
        safe: report.safe,
      });
    },

    "create-tar-gz-archive": async (p, files) => {
      const up = await needInputs(files, 1, 50, ANY, archiveLabel("Files to archive"));
      const members = membersFromUploads(up);
      const lvl = Number(p.level ?? 6);
      const out = buildTarGzBytes(members, lvl);
      const name = archiveName(p.archiveName, "archive", [".tar.gz", ".tgz", ".tar"]);
      const meta = {
        ...membersSummary(members),
        sizeAfter: out.length,
        note: "File dates and owners are not stored, so the same files always give the same archive.",
      };
      return new FileOut(new Blob([out.slice().buffer], { type: TGZ_MIME }), `${name}.tar.gz`, meta);
    },

    "extract-tar-gz-archive": async (p, files) => {
      const up = await needInputs(files, 1, 1, [".gz", ".tgz", ".tar"], archiveLabel("TAR.GZ, TGZ or TAR file"));
      const members = readTarMembers(up[0].bytes, p.skipJunk !== false);
      const base = up[0].name.toLowerCase().endsWith(".tar.gz") ? up[0].name.slice(0, -7) : up[0].name;
      return extractHelper(members, p, base, Number(p.level ?? 6));
    },

    "gzip-compress-file": async (p, files) => {
      const up = await needInputs(files, 1, 1, ANY, archiveLabel("File"));
      const data = up[0].bytes;
      if (data.length > MAX_UNCOMPRESSED) {
        throw xErr("FILE_TOO_LARGE", runtimeT("engineErrors.archive.filesUpToMbCan", { MAX_UNCOMPRESSED: MAX_UNCOMPRESSED / 1048576 }));
      }
      const lvl = Number(p.level ?? 6);
      const inner = asciiName(up[0].name, "file");
      const out = gzipBytes(data, lvl);
      const savedPercent = data.length ? Math.round(1000 * (1 - out.length / data.length)) / 10 : 0;
      return new FileOut(new Blob([out.slice().buffer], { type: TGZ_MIME }), `${inner}.gz`, {
        sizeBefore: data.length,
        sizeAfter: out.length,
        savedPercent,
      });
    },

    "gzip-decompress-file": async (_p, files) => {
      const up = await needInputs(files, 1, 1, [".gz", ".tgz"], archiveLabel("GZ file"));
      const out = inflateGzipBytes(up[0].bytes);
      const name = up[0].name,
        low = name.toLowerCase();
      let inner: string;
      if (low.endsWith(".tgz")) inner = `${asciiName(name.slice(0, -4), "archive")}.tar`;
      else if (low.endsWith(".gz") && name.length > 3) inner = asciiName(name.slice(0, -3), "decompressed");
      else inner = "decompressed";
      if (!inner.includes(".")) inner += ".out";
      return smartFileOrText(out, inner, safeMime(inner), { sizeBefore: up[0].bytes.length, sizeAfter: out.length });
    },

    "zip-to-tar-gz": async (p, files) => {
      const up = await needInputs(files, 1, 1, [".zip"], archiveLabel("ZIP file"));
      const members = await readZipMembers(up[0].bytes, p.skipJunk !== false);
      if (!members.some((m) => m.data !== null)) throw xErr("ARCHIVE_EMPTY", runtimeT("engineErrors.archive.thisZipHasNoFiles"));
      const out = buildTarGzBytes(members, Number(p.level ?? 6));
      return new FileOut(new Blob([out.slice().buffer], { type: TGZ_MIME }), `${asciiStem(up[0].name, "archive")}.tar.gz`, {
        ...membersSummary(members),
        sizeAfter: out.length,
      });
    },

    "tar-gz-to-zip": async (p, files) => {
      const up = await needInputs(files, 1, 1, [".gz", ".tgz", ".tar"], archiveLabel("TAR.GZ, TGZ or TAR file"));
      const members = readTarMembers(up[0].bytes, p.skipJunk !== false);
      if (!members.some((m) => m.data !== null)) throw xErr("ARCHIVE_EMPTY", runtimeT("engineErrors.archive.thisArchiveHasNoFiles"));
      const out = await buildZipBytes(members, Number(p.level ?? 6));
      const base = up[0].name.toLowerCase().endsWith(".tar.gz") ? up[0].name.slice(0, -7) : up[0].name;
      return new FileOut(new Blob([out.slice().buffer], { type: ZIP_MIME }), `${asciiStem(base, "archive")}.zip`, {
        ...membersSummary(members),
        sizeAfter: out.length,
      });
    },

    ...ARCHIVE_TABULAR_HANDLERS,
    ...ARCHIVE_INSPECT_HANDLERS,
  }),
);
