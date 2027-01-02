import { expect, it } from "vitest";
import { Opts } from "../../shared/opts";
import { EDIT_TOOLS } from "../edit";

function check(slug: string, input: string, option: string, expected: string, extra: Record<string, string> = {}) {
  it(slug + " " + option, async () => {
    const run = async (enabled?: boolean) =>
      (await EDIT_TOOLS["json-" + slug](new Opts({ input, ...extra, ...(enabled === undefined ? {} : { [option]: enabled }) }))).text;
    const original = await run();
    expect(await run(false)).toBe(original);
    const changed = await run(true);
    expect(changed).not.toBe(original);
    expect(changed).toContain(expected);
  });
}
for (const slug of ["editor", "beautifier", "escape", "stringify"]) check(slug, '"é😀"', "asciiOnly", "\\u00e9\\ud83d\\ude00");
const obj = '{"z":2,"a":1}';
for (const slug of ["repair", "parse", "flatten", "unflatten", "merge"])
  check(slug, obj, "sortKeys", '{\n  "a": 1,\n  "z": 2', { input2: "{}" });
check("key-extractor", obj, "sortKeys", '[\n  "a",\n  "z"');
check("object-to-array", obj, "sortKeys", "[\n  1,\n  2");
check("key-counter", '{"z":{"z":2},"a":1}', "sortKeys", "1  a\n     2  z");
check("sort-array", '["x10","x2"]', "naturalSort", '[\n  "x2"');
check("sort-keys", '{"x10":1,"x2":2}', "naturalSort", '{\n  "x2"');
check("remove-duplicates", "[1,2,1]", "keepLast", "[\n  2,\n  1\n]");
check("remove-empty-fields", '{"x":"  "}', "blankStrings", "{}");
check("split", "[1,2]", "jsonLines", "[1]\n[2]\n", { size: "1" });
check("search-replace", '["xx","xx"]', "firstOnly", '"yx",\n  "yx"', { find: "x", replace: "y" });
for (const slug of ["key-renamer", "case-converter"])
  check(slug, '{"old_key":{"old_key":1}}', "topLevelOnly", '"oldKey": {\n    "old_key": 1', { map: "old_key=oldKey" });
check("value-extractor", "[null,1]", "skipNulls", "[\n  1\n]");
check("array-to-object", '[{"id":"x"}]', "removeKey", '"x": {}');
check("array-counter", "[[],[1]]", "skipEmpty", "Arrays found: 2");
