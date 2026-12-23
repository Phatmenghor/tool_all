import { runtimeT } from "@/i18n/runtime";
/** Lazy PDFium (WASM) loader + tiny heap helpers. Imported only by the engines that need it. */
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
export type Pdfium = Any;

let instance: Promise<Pdfium> | null = null;
export const PDFIUM_WASM_URL = "/wasm/pdfium.wasm";

export function getPdfium(wasmBinary?: ArrayBuffer | Uint8Array): Promise<Pdfium> {
  if (!instance) {
    instance = (async () => {
      const { init } = await import("@embedpdf/pdfium");
      let bin: ArrayBuffer | Uint8Array | undefined = wasmBinary;
      if (!bin) {
        const res = await fetch(PDFIUM_WASM_URL);
        if (!res.ok) throw new Error(runtimeT("engineErrors.pdf.thePdfEngineCouldNot"));
        bin = await res.arrayBuffer();
      }
      const p = await init({ wasmBinary: bin as ArrayBuffer });
      p.PDFiumExt_Init();
      return p;
    })().catch((e) => {
      instance = null;
      throw e;
    });
  }
  return instance;
}

export function heapU8(p: Pdfium): Uint8Array {
  const m = p.pdfium as Any;
  return m.HEAPU8 ?? new Uint8Array(m.wasmExports.memory.buffer);
}

export function loadDocument(p: Pdfium, bytes: Uint8Array, password = ""): { doc: number; free: () => void } {
  const ptr = p.pdfium.wasmExports.malloc(bytes.length);
  heapU8(p).set(bytes, ptr);
  const doc = p.FPDF_LoadMemDocument(ptr, bytes.length, password);
  if (!doc) {
    p.pdfium.wasmExports.free(ptr);
    const err = p.FPDF_GetLastError?.() ?? 0;
    throw new Error(err === 4 ? runtimeT("engineErrors.pdf.passwordProtectedOrWrong") : runtimeT("engineErrors.pdf.thisFileCouldNotBe"));
  }
  return {
    doc,
    free: () => {
      p.FPDF_CloseDocument(doc);
      p.pdfium.wasmExports.free(ptr);
    },
  };
}

export function saveDocument(p: Pdfium, doc: number): Uint8Array {
  const writer = p.PDFiumExt_OpenFileWriter();
  try {
    if (!p.PDFiumExt_SaveAsCopy(doc, writer)) throw new Error(runtimeT("engineErrors.pdf.thePdfCouldNotBe"));
    const size = p.PDFiumExt_GetFileWriterSize(writer);
    const buf = p.pdfium.wasmExports.malloc(size);
    p.PDFiumExt_GetFileWriterData(writer, buf, size);
    const out = heapU8(p).slice(buf, buf + size);
    p.pdfium.wasmExports.free(buf);
    return out;
  } finally {
    p.PDFiumExt_CloseFileWriter(writer);
  }
}
