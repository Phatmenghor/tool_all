/* In-memory sample file builders for Document & Office and File & Archive tools. */
import type { OptionValues } from "@/components/tools/options-form";

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const ZIP_MIME = "application/zip";

export interface OfficeArchiveSample {
  files: File[];
  options?: OptionValues;
}

const SUPPORTED_SLUGS = new Set([
  "word-to-txt",
  "word-to-html",
  "word-to-markdown",
  "merge-word-documents",
  "merge-excel-workbooks",
  "split-excel-sheets",
  "remove-office-metadata",
  "create-zip-archive",
  "extract-zip-archive",
  "zip-inspector",
  "csv-to-excel",
  "excel-to-csv",
  "file-hash-generator",
  "file-checksum-verifier",
]);

/** True when a built-in local sample exists for this Office or Archive tool. */
export function hasOfficeArchiveSample(slug: string): boolean {
  return SUPPORTED_SLUGS.has(slug);
}

async function buildSampleDocx(opts: {
  filename: string;
  heading: string;
  paragraphs: string[];
  table?: [string[], string[]];
  withMetadata?: boolean;
}): Promise<File> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();

  const contentTypes = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
    '<Default Extension="xml" ContentType="application/xml"/>',
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>',
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>',
    ...(opts.withMetadata
      ? [
          '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>',
          '<Override PartName="/word/comments.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml"/>',
        ]
      : []),
    "</Types>",
  ].join("");

  const rootRels = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>',
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>',
    ...(opts.withMetadata
      ? [
          '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>',
        ]
      : []),
    "</Relationships>",
  ].join("");

  const coreXml = opts.withMetadata
    ? '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/"><dc:title>Q4 Operations Draft</dc:title><dc:creator>Sok Dara</dc:creator><cp:lastModifiedBy>Chan Nary</cp:lastModifiedBy><dcterms:created>2026-01-15T08:30:00Z</dcterms:created></cp:coreProperties>'
    : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Sample Report</dc:title></cp:coreProperties>';

  const tableXml = opts.table
    ? `<w:tbl>${opts.table
        .map(
          (row) =>
            `<w:tr>${row.map((cell) => `<w:tc><w:p><w:r><w:t xml:space="preserve">${cell}</w:t></w:r></w:p></w:tc>`).join("")}</w:tr>`,
        )
        .join("")}</w:tbl>`
    : "";

  const paraXml = opts.paragraphs
    .map((p) => `<w:p><w:r><w:t xml:space="preserve">${p}</w:t></w:r></w:p>`)
    .join("");

  const docXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">',
    "<w:body>",
    `<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:b/><w:t>${opts.heading}</w:t></w:r></w:p>`,
    paraXml,
    tableXml,
    '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/></w:sectPr>',
    "</w:body></w:document>",
  ].join("");

  zip.file("[Content_Types].xml", contentTypes);
  zip.file("_rels/.rels", rootRels);
  zip.file("docProps/core.xml", coreXml);
  zip.file("word/document.xml", docXml);

  if (opts.withMetadata) {
    zip.file(
      "docProps/app.xml",
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Learning Mode Office</Application><Company>Mekong Studio</Company></Properties>',
    );
    zip.file(
      "word/comments.xml",
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:comments xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:comment w:id="0" w:author="Sok Dara" w:initials="SD"><w:p><w:r><w:t>Checked figures.</w:t></w:r></w:p></w:comment></w:comments>',
    );
  }

  const bytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
  return new File([bytes.slice().buffer], opts.filename, { type: DOCX_MIME });
}

async function buildSampleXlsx(filename: string, sheets: Array<{ name: string; rows: Array<Array<string | number>> }>): Promise<File> {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  for (const sheet of sheets) {
    const ws = wb.addWorksheet(sheet.name);
    for (const row of sheet.rows) ws.addRow(row);
  }
  const buf = await wb.xlsx.writeBuffer();
  const bytes = new Uint8Array(buf);
  return new File([bytes.slice().buffer], filename, { type: XLSX_MIME });
}

async function buildSampleZip(): Promise<File> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  zip.file("readme.txt", "Learning Mode sample archive\nLine 2: safe text entry.\n");
  zip.file("data/orders.csv", "id,city,total\n00101,Phnom Penh,42.5\n00102,Siem Reap,19.0\n");
  zip.file("config/app.json", JSON.stringify({ env: "demo", version: 2 }, null, 2) + "\n");
  const bytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
  return new File([bytes.slice().buffer], "sample-bundle.zip", { type: ZIP_MIME });
}

/** Creates local sample files (and starter option overrides when helpful) for the given Office or Archive tool. */
export async function createOfficeArchiveSample(slug: string): Promise<OfficeArchiveSample | null> {
  if (slug === "word-to-txt" || slug === "word-to-html" || slug === "word-to-markdown") {
    return {
      files: [
        await buildSampleDocx({
          filename: "sample-report.docx",
          heading: "Quarterly Summary",
          paragraphs: [
            "Revenue grew across Phnom Penh and Siem Reap branches during Q4.",
            "All figures below are in USD and verified locally.",
          ],
          table: [
            ["Branch", "Orders"],
            ["Phnom Penh", "128"],
          ],
        }),
      ],
    };
  }

  if (slug === "merge-word-documents") {
    return {
      files: [
        await buildSampleDocx({
          filename: "part-1.docx",
          heading: "Section 1: Overview",
          paragraphs: ["First document paragraph for merging."],
        }),
        await buildSampleDocx({
          filename: "part-2.docx",
          heading: "Section 2: Next Steps",
          paragraphs: ["Second document paragraph placed after the page break."],
        }),
      ],
    };
  }

  if (slug === "remove-office-metadata") {
    return {
      files: [
        await buildSampleDocx({
          filename: "draft-with-metadata.docx",
          heading: "Internal Draft",
          paragraphs: ["Remove author, company, timestamps and reviewer names before sharing."],
          withMetadata: true,
        }),
      ],
    };
  }

  if (slug === "merge-excel-workbooks") {
    return {
      files: [
        await buildSampleXlsx("sales-q1.xlsx", [
          {
            name: "Q1",
            rows: [
              ["Region", "Orders", "Revenue"],
              ["Phnom Penh", 48, 2400],
              ["Siem Reap", 22, 1100],
            ],
          },
        ]),
        await buildSampleXlsx("sales-q2.xlsx", [
          {
            name: "Q2",
            rows: [
              ["Region", "Orders", "Revenue"],
              ["Battambang", 19, 950],
              ["Kampot", 15, 780],
            ],
          },
        ]),
      ],
    };
  }

  if (slug === "split-excel-sheets" || slug === "excel-to-csv") {
    return {
      files: [
        await buildSampleXlsx("quarterly-sales.xlsx", [
          {
            name: "Q1",
            rows: [
              ["Order ID", "City", "Amount"],
              ["00101", "Phnom Penh", 125.5],
              ["00102", "Siem Reap", 89.0],
            ],
          },
          {
            name: "Q2",
            rows: [
              ["Order ID", "City", "Amount"],
              ["00201", "Battambang", 64.25],
              ["00202", "Kampot", 142.0],
            ],
          },
        ]),
      ],
    };
  }

  if (slug === "create-zip-archive") {
    return {
      files: [
        new File(["Learning Mode sample notes\n"], "notes.txt", { type: "text/plain" }),
        new File(["id,name,city\n001,Sok Dara,Phnom Penh\n002,Chan Nary,Siem Reap\n"], "contacts.csv", { type: "text/csv" }),
      ],
      options: { archiveName: "sample-archive" },
    };
  }

  if (slug === "extract-zip-archive" || slug === "zip-inspector") {
    return { files: [await buildSampleZip()] };
  }

  if (slug === "csv-to-excel") {
    const csv = [
      "code,name,city,amount,active",
      "00101,Sok Dara,Phnom Penh,125.50,true",
      "00102,Chan Nary,Siem Reap,89.00,true",
      "00103,Vann Pich,Kampot,42.25,false",
    ].join("\n");
    return {
      files: [new File([csv], "orders.csv", { type: "text/csv" })],
      options: { sheetName: "Orders" },
    };
  }

  if (slug === "file-hash-generator") {
    return {
      files: [new File(["Learning Mode sample file\n"], "hello.txt", { type: "text/plain" })],
    };
  }

  if (slug === "file-checksum-verifier") {
    const text = "Learning Mode sample file\n";
    const { sha256 } = await import("@noble/hashes/sha2.js");
    const digest = Array.from(sha256(new TextEncoder().encode(text)))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    return {
      files: [new File([text], "hello.txt", { type: "text/plain" })],
      options: { expected: `${digest}  hello.txt`, algorithm: "auto" },
    };
  }

  return null;
}
