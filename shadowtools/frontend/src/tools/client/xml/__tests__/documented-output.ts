/* Normalizes only randomized or binary results by inspecting their actual contents. */
import { XML_ENGINES } from "..";
import { FileOut, TextOut, type EngineResult } from "../../shared/report";
import type { ClientToolInput } from "@/tools/types";

export async function documentedOutput(slug: string, result: EngineResult, input: ClientToolInput): Promise<string> {
  if (result instanceof FileOut) {
    const ExcelJS = (await import("exceljs")).default;
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await result.blob.arrayBuffer());
    const sheet = workbook.worksheets[0];
    const rows = Array.from({ length: sheet.rowCount }, (_, index) => {
      const row = sheet.getRow(index + 1);
      return Array.from({ length: sheet.columnCount }, (_, col) => row.getCell(col + 1).text);
    });
    return JSON.stringify({ filename: result.filename, sheet: sheet.name, rows }, null, 2);
  }
  if (!(result instanceof TextOut)) return JSON.stringify(result, null, 2);
  if (slug === "xml-encryption") {
    const plaintext = await XML_ENGINES["xml-decryption"]({ ...input, text: result.text });
    if (!(plaintext instanceof TextOut)) throw new Error("Expected decrypted XML");
    const envelope = new DOMParser().parseFromString(result.text, "application/xml");
    return JSON.stringify(
      {
        envelope: envelope.documentElement.localName,
        algorithm: envelope.getElementsByTagNameNS("http://www.w3.org/2001/04/xmlenc#", "EncryptionMethod")[0].getAttribute("Algorithm"),
        authenticatedPlaintext: plaintext.text,
      },
      null,
      2,
    );
  }
  if (slug === "xml-digital-signature-generator") {
    const verified = await XML_ENGINES["xml-digital-signature-validator"]({ ...input, text: result.text });
    return JSON.stringify(verified, null, 2);
  }
  return result.text;
}
