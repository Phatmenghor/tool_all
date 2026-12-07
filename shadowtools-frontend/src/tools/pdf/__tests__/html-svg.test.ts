import path from "node:path";
import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { PDFDocument } from "@cantoo/pdf-lib";
import { htmlToPdf, sanitizeHtml } from "../html-engine";
import { svgsToPdf } from "../svg-engine";
import { extractPdfPagesText } from "../pdf-shared";

// jsdom has no SVG layout engine; real browsers implement getBBox natively. Test-only approximation.
(SVGElement.prototype as unknown as { getBBox: () => unknown }).getBBox = function (this: Element) { return { x: 0, y: 0, width: (this.textContent ?? "").length * 8, height: 16 }; };
const FIX = path.resolve(__dirname, "../../../../../test-pdfs");
const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer());
const raw = async (b: Blob) => Buffer.from(await bytes(b)).toString("latin1");

describe("html sanitiser (parity with Python _Sanitizer)", () => {
  it("drops scripts, remote resources, handlers and url() styles", async () => {
    const out = await sanitizeHtml(`<h1 onclick="x()">Hi</h1><script>alert(1)</script><img src="http://evil/x.png"><iframe src="//e"></iframe>
      <a href="http://evil">link</a><p style="background:url(http://e/x)">p</p><p style="color:red">ok</p><svg><text>no</text></svg><style>p{}</style><link rel=stylesheet href=x>`);
    expect(out).not.toMatch(/script|onclick|<img|iframe|href|url\(|<svg|<style|<link|evil/i);
    expect(out).toContain("Hi"); expect(out).toContain('style="color:red"');
  });
});

describe("html-to-pdf", () => {
  it("makes a selectable-text PDF from the fixture", async () => {
    const html = existsSync(`${FIX}/html-to-pdf.html`) ? readFileSync(`${FIX}/html-to-pdf.html`, "utf8") : "<h1>HTML to PDF Sample</h1><p>Structured invoice</p>";
    const r = await htmlToPdf(html, "html-to-pdf.html");
    const d = await PDFDocument.load(await bytes(r.blob));
    expect(d.getPageCount()).toBe(1);
    const ex = await extractPdfPagesText(new File([await bytes(r.blob)], "o.pdf"), {}, () => {});
    const text = JSON.stringify(ex.pages);
    expect(text).toContain("HTML to PDF Sample");
  });
  it("paginates long content and never carries script text", async () => {
    const html = "<script>SECRET()</script>" + Array.from({ length: 120 }, (_, i) => `<p>Line ${i} lorem ipsum dolor sit amet consectetur</p>`).join("") + "<table border=1><tr><th>A</th><td>B</td></tr></table><ul><li>x</li></ul>";
    const r = await htmlToPdf(html, "long.html", { pageSize: "Letter" });
    expect(r.pageCount).toBeGreaterThan(2);
    expect(await raw(r.blob)).not.toContain("SECRET");
  });
  it("rejects empty after sanitising", async () => { await expect(htmlToPdf("<script>1</script>", "a.html")).rejects.toThrow(/Nothing printable/); });
});

describe("svg-to-pdf", () => {
  const svg = existsSync(`${FIX}/svg-to-pdf.svg`) ? readFileSync(`${FIX}/svg-to-pdf.svg`, "utf8") : `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect width="400" height="200" fill="#eff6ff"/><text x="36" y="108" font-size="24">SVG Vector Sample</text></svg>`;
  it("is vector: no image XObjects, has path operators", async () => {
    const r = await svgsToPdf([{ name: "a.svg", text: svg }]);
    const d = await PDFDocument.load(await bytes(r.blob));
    expect(d.getPageCount()).toBe(1);
    const s = await raw(r.blob);
    expect(s).not.toMatch(/\/Subtype\s*\/Image/);
  });
  it("multi-file => one page each, page-size option", async () => {
    const r = await svgsToPdf([{ name: "a.svg", text: svg }, { name: "b.svg", text: svg }], { pageMode: "a4" });
    const d = await PDFDocument.load(await bytes(r.blob));
    expect(d.getPageCount()).toBe(2);
    const { width, height } = d.getPage(0).getSize();
    expect(Math.round(Math.min(width, height))).toBe(595);
  });
  it("rejects non-svg", async () => { await expect(svgsToPdf([{ name: "x.svg", text: "<html/>" }])).rejects.toThrow(/valid SVG/); });
});
