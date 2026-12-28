/** Defects found by visual review V001-V006 / W34: Khmer report words, option labels, secrets, input checking, column output. */
import { afterEach, describe, expect, it } from "vitest";
import { translator } from "@/i18n";
import { reportTable, reportTitle } from "@/i18n/report-words";
import { API_TOOLS } from "@/tools/client/api";
import { redactHeaderValue } from "@/tools/client/api/core/http";
import { isSecretHeader } from "@/tools/client/api/core/request";
import { Opts } from "@/tools/client/shared/opts";
import type { ToolDetail } from "@/features/categories";
import { firstBoxLanguage } from "@/workspace/layouts/editor-output";
import { localizeToolDetail } from "@/workspace/lib/localize-detail";
import { isColumnLayout } from "@/workspace/viewers/code-view";

const khmerPage = () => (document.documentElement.lang = "km");
afterEach(() => (document.documentElement.lang = "en"));

const run = async (slug: string, sample = 0) => {
  const tool = API_TOOLS[slug];
  const s = tool.samples[sample];
  const defaults = Object.fromEntries(tool.options.filter((o) => o.default !== undefined).map((o) => [o.name, o.default]));
  const options = { ...defaults, ...s.options, ...(s.input !== undefined ? { input: s.input } : {}) };
  return ((await tool.run({ text: s.input ?? "", options })) as { text: string }).text;
};

describe("Khmer report words", () => {
  it("leaves an English page exactly as the engine wrote it", () => {
    expect(reportTitle("Browser request: request")).toBe("Browser request: request");
    expect(reportTable(["Metric", "Value"], [["count", "15"]])).toEqual({ head: ["Metric", "Value"], rows: [["count", "15"]] });
  });

  it("translates headings, headers and metric names, never the visitor's own cells", () => {
    khmerPage();
    expect(reportTitle("Score")).toBe("ពិន្ទុ");
    expect(reportTitle("Certificate 1")).toBe("វិញ្ញាបនបត្រ 1");
    expect(reportTitle("--retry")).toBe("--retry");
    expect(reportTable(["Metric", "Value"], [["count", "count"]])).toEqual({ head: ["ម៉ែត្រិក", "តម្លៃ"], rows: [["ចំនួន", "count"]] });
    expect(reportTable(["Endpoint", "Errors"], [["count", "0"]]).rows).toEqual([["count", "0"]]);
  });

  it("writes the CORS tester sample in Khmer without sending anything", async () => {
    khmerPage();
    const text = await run("api-cors-tester");
    expect(text).toContain("## សេចក្ដីសន្និដ្ឋានសម្រាប់ header ដែលបានបិទភ្ជាប់\nអនុញ្ញាត");
    expect(text).toContain("គ្មានអ្វីត្រូវបានផ្ញើទេ");
    expect(text).not.toContain("Live browser result");
  });

  it("keeps both CORS samples offline", async () => {
    for (const slug of ["api-cors-tester", "api-cors-preflight-tester"])
      for (const i of [0, 1]) expect(await run(slug, i)).toContain("Nothing was sent.");
  });
});

describe("option labels", () => {
  const detail = (name: string, label: string, values: string[] = []) =>
    ({
      definition: {
        options: [{ name, label, labelKh: label, type: "select", options: values.map((v) => ({ value: v, label: v, labelKh: v })) }],
      },
    }) as unknown as ToolDetail;
  const field = (d: ToolDetail) => localizeToolDetail(translator("kh"), d, true).definition.options![0];

  it.each([
    ["ttlSec", "Ttl Sec", "TTL (sec)"],
    ["baseMs", "Base Ms", "Base (ms)"],
    ["maxBodyMb", "Max Body Mb", "Max body (MB)"],
    ["url", "Url", "URL"],
    ["dbMaxConnections", "Db Max Connections", "DB max connections"],
  ])("writes %s properly in both languages", (name, label, expected) => {
    const f = field(detail(name, label));
    expect(f.label).toBe(expected);
    expect(f.labelKh).not.toBe(label);
  });

  it("keeps a label somebody wrote by hand", () => {
    expect(field(detail("url", "Page to test")).label).toBe("Page to test");
  });

  it("does not call a request count or a Docker volume sound volume", () => {
    const volumeKh = (other: string) => field(detail("mode", "Mode", ["volume", other])).options![0].labelKh;
    expect(volumeKh("concurrency")).toBe("ចំនួនសំណើ");
    expect(volumeKh("filesystem")).toBe("Volume (Docker)");
  });

  it("names the option in a missing-value error", () => {
    expect(() => new Opts({}).str("maxAge", null, true)).toThrow("'Max age' is required.");
  });
});

describe("secrets and layout", () => {
  it("hides the GitLab webhook token", async () => {
    expect(isSecretHeader("X-Gitlab-Token")).toBe(true);
    expect(redactHeaderValue("X-Gitlab-Token", "my-gitlab-token")).toBe("<redacted>");
    const text = await run("gitlab-webhook-tester");
    expect(text).toContain("X-Gitlab-Token");
    expect(text).not.toContain("my-gitlab-token");
  });

  it("checks only JSON-looking text as JSON", () => {
    expect(firstBoxLanguage("json", "GET /users\nPOST /users")).toBe("text");
    expect(firstBoxLanguage("json", 'syntax = "proto3";')).toBe("text");
    expect(firstBoxLanguage("json", '{"a":')).toBe("json");
    expect(firstBoxLanguage("json", "not json")).toBe("json");
  });

  it("scrolls column output instead of wrapping it", () => {
    expect(isColumnLayout(["Method    Safe  Idempotent", "--------  ----  ----------"])).toBe(true);
    expect(isColumnLayout(["code  name                 http  meaning / when / retry"])).toBe(true);
    expect(isColumnLayout(["Two sentences.  With double spaces.", "- a list item"])).toBe(false);
  });
});
