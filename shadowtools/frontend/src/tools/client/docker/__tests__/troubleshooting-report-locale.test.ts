import { expect, it, vi } from "vitest";
import { troubleshootingTools } from "../tools/troubleshooting";
import { run } from "./a-util";

it("renders Khmer troubleshooting report sections while retaining the supplied title and masking the excerpt", async () => {
  vi.stubGlobal("document", { documentElement: { lang: "km" } });
  try {
    const tool = troubleshootingTools["docker-troubleshooting-report-generator"];
    const input = "Bind for 0.0.0.0:8080 failed: port is already allocated\npassword=fixture-value";
    const report = (await run(tool, input, { title: "Port conflict", excerptLines: 2 })).text;

    expect(report.split("\n")[0]).toBe("# Port conflict");
    expect(report).toContain("## បរិស្ថាន");
    expect(report).toContain("រកមិនឃើញបន្ទាត់ docker version ឬ docker info");
    expect(report).toContain("## ការវិភាគ");
    expect(report).toContain("## 1. port-allocated (error)");
    expect(report).toContain("## អត្ថបទដកស្រង់ (បានបិទបាំង)");
    expect(report).toMatch(/បានពិនិត្យលំនាំដែលស្គាល់ចំនួន \d+/);
    expect(report).not.toContain("fixture-value");
  } finally {
    vi.unstubAllGlobals();
  }
});
