import JSZip from "jszip";
import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "xml-tools";
const source = "<sample><label>007</label><active>false</active><tag>a</tag><tag>b</tag></sample>";
const models = [
  ["typescript", ["label: string;", "active: string;", "tag: string[];"]],
  ["c-sharp", ["public string Label", "public string Active", "public List<string> Tag"]],
  ["kotlin", ["val label: String", "val active: String", "val tag: List<String>"]],
  ["go", ['Label string `json:"label"`', 'Active string `json:"active"`', 'Tag []string `json:"tag"`']],
  ["php", ["public string $label;", "public string $active;", "/** @var string[] */", "public array $tag;"]],
] as const;

for (const [language, declarations] of models) {
  const slug = "xml-to-" + language;
  kat(category, slug, "Hand-written fields for XML text and repeated elements", async () => {
    const output = await run(category, slug, { source, rootName: "Fixture" });
    for (const line of declarations) expect(output).toContain(line);
  });
}

kat(category, "xml-to-excel", "Hand-mapped worksheet cells decoded from OOXML", async () => {
  const output = await run(category, "xml-to-excel", {
    source: "<items><item><id>007</id><label>café</label></item><item><id>012</id><label>漢字</label></item></items>",
  });
  const bytes = await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(output.blob);
  });
  const zip = await JSZip.loadAsync(bytes);
  const xml = async (name: string) => new DOMParser().parseFromString(await zip.file(name)!.async("text"), "application/xml");
  const sheet = await xml("xl/worksheets/sheet1.xml");
  const strings = await xml("xl/sharedStrings.xml");
  expect(
    Array.from(sheet.getElementsByTagName("row"), (row) =>
      Array.from(row.getElementsByTagName("c"), (cell) => {
        expect(cell.getAttribute("t")).toBe("s");
        return strings.getElementsByTagName("si")[Number(cell.getElementsByTagName("v")[0].textContent)].textContent;
      }),
    ),
  ).toEqual([
    ["id", "label"],
    ["007", "café"],
    ["012", "漢字"],
  ]);
});
