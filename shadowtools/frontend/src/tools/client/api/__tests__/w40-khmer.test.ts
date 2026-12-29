import { table } from "../tools/openapi-kit";
import { expect, it, vi } from "vitest";
import { khApiLine } from "../core/kh";

it.each([
  ["FAILED (network-or-cors) after 17 ms: fetch failed", "បរាជ័យ (network-or-cors) បន្ទាប់ពី 17 ms៖ fetch failed"],
  ["FAIL  latency 42.5 ms (limit 30 ms)", "បរាជ័យ  រយៈពេលរង់ចាំ 42.5 ms (កម្រិត 30 ms)"],
  ["PASS  status OK (expected OK)", "ជាប់  ស្ថានភាព OK (រំពឹង OK)"],
  ["Finding: 3 message(s) were planned but the log says 2 were sent.", "លទ្ធផល៖ គ្រោងផ្ញើ 3 សារ តែកំណត់ហេតុបង្ហាញថាបានផ្ញើ 2 សារ។"],
  ...["constructor", "__proto__", "toString"].map((key) => [key, key]),
])("localizes gRPC reports and keeps identifiers intact – %s", (line, expected) => {
  expect(khApiLine(line)).toBe(expected);
});

it("translates OpenAPI headings only, before padding", () => {
  const render = () => table(["METHOD", "PATH"], [["GET", "PATH"]]);
  vi.stubGlobal("document", { documentElement: { lang: "km" } });
  try {
    expect(render().split("\n")[0]).toBe("វិធីសាស្ត្រ  ផ្លូវ");
    expect(render()).toMatch(/GET +PATH$/);
  } finally {
    vi.unstubAllGlobals();
  }
  expect(render()).toBe("METHOD  PATH\n------  ----\nGET     PATH");
});
