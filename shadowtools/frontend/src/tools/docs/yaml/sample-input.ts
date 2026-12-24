/* Builds a workspace example input, including XLSX files from declarative workbook examples. */
import type { ClientToolInput } from "@/tools/types";
import type { YamlSample } from "./samples";

export async function yamlSampleInput(fixture: YamlSample): Promise<ClientToolInput> {
  const input: ClientToolInput = {
    text: fixture.source,
    options: { source: fixture.source, input: fixture.source, ...fixture.options },
  };
  if (!fixture.workbook) return input;
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  for (const sheet of fixture.workbook.sheets) workbook.addWorksheet(sheet.name).addRows(sheet.rows);
  const bytes = new Uint8Array(await workbook.xlsx.writeBuffer());
  const file = new File([bytes], "example.xlsx", {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  return { ...input, files: [file] };
}
