/* BSON and MessagePack against byte strings taken from the published specifications (bsonspec.org, msgpack.org)
 * and the JSON table viewer against a hand-made table. */
import { describe, expect, it } from "vitest";
import { JSON_ENGINES } from "..";
import type { TextOut } from "../../shared/report";

const run = async (slug: string, input: string, options: Record<string, unknown> = {}) =>
  ((await JSON_ENGINES[slug]({ text: input, options: { input, ...options } })) as TextOut).text;
const decode = async (slug: string, hex: string) => JSON.parse(await run(slug, hex.replace(/\s/g, "")));

describe("bson-to-json", () => {
  it.each([
    ['{"hello":"world"}', "16000000 02 68656c6c6f00 06000000 776f726c6400 00"],
    [
      '{"BSON":["awesome",5.05,1986]}',
      "31000000 04 42534f4e00 26000000 02 3000 08000000 617765736f6d6500 01 3100 3333333333331440 10 3200 c2070000 00 00",
    ],
    // int64, boolean, null and an embedded document
    ['{"a":4294967296,"b":true,"c":null,"d":{}}', "1f000000 12 6100 0000000001000000 08 6200 01 0a 6300 03 6400 0500000000 00"],
  ])("decodes %s", async (json, hex) => {
    expect(await decode("bson-to-json", hex)).toEqual(JSON.parse(json));
  });

  it("rejects a document shorter than its own length field", async () => {
    await expect(run("bson-to-json", "160000000268656c")).rejects.toThrow();
  });
});

describe("messagepack-to-json", () => {
  it.each([
    ['{"compact":true,"schema":0}', "82 a7 636f6d70616374 c3 a6 736368656d61 00"],
    [
      "[null,false,127,-32,255,65535,4294967295,-128,-32768,-2147483648,1.5]",
      "9b c0 c2 7f e0 ccff cdffff ceffffffff d080 d18000 d280000000 cb3ff8000000000000",
    ],
    ['["abc","ß"]', "92 d903616263 a2c39f"],
  ])("decodes %s", async (json, hex) => {
    expect(await decode("messagepack-to-json", hex)).toEqual(JSON.parse(json));
  });

  it("rejects a truncated array", async () => {
    await expect(run("messagepack-to-json", "9201")).rejects.toThrow();
  });
});

describe("json-table-viewer", () => {
  const input = '[{"name":"beta","n":2},{"name":"alpha","n":10},{"name":"gamma","n":-1,"extra":true}]';
  const lines = async (options: Record<string, unknown>) => (await run("json-table-viewer", input, options)).trimEnd().split("\n");
  const cells = (line: string) => line.split("|").map((c) => c.trim());

  it("lists the union of columns and every row", async () => {
    const out = await lines({});
    expect(cells(out[0])).toEqual(["name", "n", "extra"]);
    expect(out.slice(2, 5).map((l) => cells(l)[0])).toEqual(["beta", "alpha", "gamma"]);
    expect(out.at(-1)).toContain("1-3");
  });

  it("sorts numbers numerically and pages the result", async () => {
    const out = await lines({ sortBy: "n", order: "desc", pageSize: 2, page: 2 });
    expect(out.slice(2, -2).map((l) => cells(l).slice(0, 2))).toEqual([["gamma", "-1"]]);
  });

  it("filters rows by the search text", async () => {
    const out = await lines({ search: "alp" });
    expect(out.slice(2, -2).map((l) => cells(l)[0])).toEqual(["alpha"]);
  });
});
