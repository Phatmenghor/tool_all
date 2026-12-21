#!/usr/bin/env node
/**
 * Builds the per-category test-file folders used by the admin "Test files" picker
 * (/admin/tools/<slug> -> click the upload box). Every file is named after the tool it is for
 * (`<slug>.<ext>`, or `<slug>-1.<ext>`, `<slug>-2.<ext>` … for multi-file tools), so the picker
 * shows the right file first.
 *
 * Sources: testing/pdfs and testing/fixtures (both already in the repo). Run from the repo root:
 *   node testing/images/build-test-files.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "..", "..");
const PDFS = path.join(repo, "testing", "pdfs");
const FX = path.join(repo, "testing", "fixtures");

const src = (...p) => {
  const f = path.join(...p);
  if (!fs.existsSync(f)) throw new Error(`missing source fixture: ${f}`);
  return f;
};

/** category -> [targetName, sourcePath][] */
const PLAN = {
  "pdf-tools": [
    ["pdf-to-word.pdf", src(PDFS, "pdf-to-word.pdf")],
    ["pdf-to-excel.pdf", src(PDFS, "pdf-to-excel.pdf")],
    ["pdf-to-powerpoint.pdf", src(PDFS, "pdf-to-powerpoint.pdf")],
    ["pdf-to-jpg.pdf", src(PDFS, "pdf-to-jpg.pdf")],
    ["pdf-to-png.pdf", src(PDFS, "pdf-to-png.pdf")],
    ["word-to-pdf.docx", src(PDFS, "word-to-pdf.docx")],
    ["excel-to-pdf.xlsx", src(PDFS, "excel-to-pdf.xlsx")],
    ["powerpoint-to-pdf.pptx", src(PDFS, "powerpoint-to-pdf.pptx")],
    ["jpg-to-pdf.jpg", src(PDFS, "jpg-to-pdf.jpg")],
    ["png-to-pdf.png", src(PDFS, "png-to-pdf.png")],
    ["merge-pdf-1.pdf", src(PDFS, "merge-pdf.pdf")],
    ["merge-pdf-2.pdf", src(PDFS, "merge-pdf-2.pdf")],
    ["split-pdf.pdf", src(PDFS, "split-pdf.pdf")],
    ["delete-pdf-pages.pdf", src(PDFS, "delete-pdf-pages.pdf")],
    ["extract-pdf-pages.pdf", src(PDFS, "extract-pdf-pages.pdf")],
    ["rearrange-pdf-pages.pdf", src(PDFS, "rearrange-pdf-pages.pdf")],
    ["rotate-pdf.pdf", src(PDFS, "rotate-pdf.pdf")],
    ["add-page-numbers.pdf", src(PDFS, "add-page-numbers.pdf")],
    ["watermark-pdf.pdf", src(PDFS, "watermark-pdf.pdf")],
    ["protect-pdf.pdf", src(PDFS, "protect-pdf.pdf")],
    ["unlock-pdf.pdf", src(PDFS, "unlock-pdf.pdf")],
    ["compress-pdf.pdf", src(PDFS, "compress-pdf.pdf")],
    ["sign-pdf.pdf", src(PDFS, "sign-pdf.pdf")],
  ],
  "audio-tools": [
    ["audio-format-converter.wav", src(FX, "sample.wav")],
    ["audio-trimmer-cutter.mp3", src(FX, "sample.mp3")],
    ["audio-merger-joiner-1.mp3", src(FX, "sample.mp3")],
    ["audio-merger-joiner-2.mp3", src(FX, "sample2.mp3")],
    ["audio-compressor-size-reducer.wav", src(FX, "sample2.wav")],
    ["audio-volume-normalizer-booster.mp3", src(FX, "sample.mp3")],
    ["audio-speed-pitch-changer.mp3", src(FX, "sample2.mp3")],
    ["audio-ringtone-maker.mp3", src(FX, "sample.mp3")],
    ["audio-noise-reduction-highpass-filter.wav", src(FX, "sample.wav")],
  ],
  "video-tools": [
    ["video-format-converter.mp4", src(FX, "sample.mp4")],
    ["video-compressor-target-size.mp4", src(FX, "sample.mp4")],
    ["video-trimmer-cutter.mp4", src(FX, "sample.mp4")],
    ["video-merger-concatenator-1.mp4", src(FX, "sample.mp4")],
    ["video-merger-concatenator-2.mp4", src(FX, "sample2.mp4")],
    ["video-resizer-aspect-ratio-cropper.mp4", src(FX, "sample2.mp4")],
    ["video-to-audio-extractor.mp4", src(FX, "sample.mp4")],
    ["video-mute-remove-audio.mp4", src(FX, "sample.mp4")],
    ["video-to-gif-converter.mp4", src(FX, "sample2.mp4")],
    ["video-speed-changer.mp4", src(FX, "sample.mp4")],
    ["video-rotate-flip-editor.mp4", src(FX, "sample2.mp4")],
  ],
  "document-office-tools": [
    ["word-to-txt.docx", src(FX, "office", "sample.docx")],
    ["word-to-html.docx", src(FX, "office", "sample.docx")],
    ["word-to-markdown.docx", src(FX, "office", "sample.docx")],
    ["merge-word-documents-1.docx", src(FX, "office", "sample.docx")],
    ["merge-word-documents-2.docx", src(PDFS, "word-to-pdf.docx")],
    ["merge-excel-workbooks-1.xlsx", src(FX, "office", "sample.xlsx")],
    ["merge-excel-workbooks-2.xlsx", src(FX, "office", "sample-2.xlsx")],
    ["split-excel-sheets.xlsx", src(FX, "office", "sample.xlsx")],
    ["powerpoint-to-images.pptx", src(FX, "office", "sample.pptx")],
    ["remove-office-metadata-1.docx", src(FX, "office", "sample.docx")],
    ["remove-office-metadata-2.xlsx", src(FX, "office", "sample.xlsx")],
    ["remove-office-metadata-3.pptx", src(FX, "office", "sample.pptx")],
  ],
  "file-archive-tools": [
    ["create-zip-archive-1.txt", src(FX, "data", "sample.txt")],
    ["create-zip-archive-2.csv", src(FX, "data", "sample.csv")],
    ["create-zip-archive-3.png", src(FX, "img", "sample.png")],
    ["extract-zip-archive.zip", src(FX, "archive", "sample.zip")],
    ["zip-inspector.zip", src(FX, "archive", "sample.zip")],
    ["csv-to-excel.csv", src(FX, "data", "sample.csv")],
    ["excel-to-csv.xlsx", src(FX, "office", "sample.xlsx")],
    ["file-hash-generator-1.txt", src(FX, "data", "sample.txt")],
    ["file-hash-generator-2.pdf", src(FX, "pdf", "sample.pdf")],
    ["file-checksum-verifier.pdf", src(FX, "pdf", "sample.pdf")],
  ],
  "data-csv-tools": [
    ["clean-csv-data.csv", src(FX, "data", "sample.csv")],
    ["deduplicate-csv-rows.csv", src(FX, "data", "sample.csv")],
    ["filter-csv-rows.csv", src(FX, "data", "sample.csv")],
    ["sort-csv-rows.csv", src(FX, "data", "sample.csv")],
    ["split-csv-file.csv", src(FX, "data", "sample.csv")],
    ["csv-to-sql-inserts.csv", src(FX, "data", "sample.csv")],
  ],
  "qr-barcode-tools": [
    ["styled-qr-code-generator.png", src(FX, "img", "sample.png")],
    ["qr-code-scanner.png", src(FX, "img", "qr.png")],
    ["barcode-scanner.png", src(FX, "img", "barcode.png")],
  ],
  "security-privacy-tools": [
    ["encrypted-file-vault.txt", src(FX, "data", "sample.txt")],
  ],
};

/** Files every tool should refuse or handle cleanly (shown in the "Negative" tab). */
const NEGATIVE_EXTRA = {
  "corrupt.pdf": Buffer.from("%PDF-1.4\nthis is not a real pdf body\n"),
  "corrupt.mp3": Buffer.from("ID3 not really audio"),
  "corrupt.mp4": Buffer.from("not a real mp4 file"),
  "corrupt.zip": Buffer.from("PK\u0003\u0004broken"),
  "corrupt.docx": Buffer.from("not a real docx"),
  "empty.csv": Buffer.alloc(0),
};

const root = here;
for (const [category, files] of Object.entries(PLAN)) {
  const dir = path.join(root, category);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, from] of files) fs.copyFileSync(from, path.join(dir, name));
  console.log(`${category}: ${files.length} file(s)`);
}

const neg = path.join(root, "negative-tests");
fs.mkdirSync(neg, { recursive: true });
for (const [name, bytes] of Object.entries(NEGATIVE_EXTRA)) fs.writeFileSync(path.join(neg, name), bytes);
console.log(`negative-tests: +${Object.keys(NEGATIVE_EXTRA).length} file(s)`);

// GIF & Animation was removed from the catalog: its folder is no longer used by any tool.
fs.rmSync(path.join(root, "gif-animation-tools"), { recursive: true, force: true });
