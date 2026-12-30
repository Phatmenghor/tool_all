import { expect, it, vi, afterEach } from "vitest";
import { HTTP_NETWORK_TOOLS } from "../tools/http-network";
import { localizeApi } from "../core/kh";
import { TextOut } from "../../shared/report";

afterEach(() => {
  vi.unstubAllGlobals();
});
it.each(["en", "km"])("keeps HTTP evidence and standards in %s", async (lang) => {
  vi.stubGlobal("document", { documentElement: { lang } });
  const tool = HTTP_NETWORK_TOOLS["http-version-inspector"];
  const sample = tool.samples[0];
  const result = localizeApi(await tool.run({ text: sample.input!, options: sample.options ?? {} }));
  expect(result).toBeInstanceOf(TextOut);
  const { text } = result as TextOut;
  expect(text).toContain('alt-svc: h3=":443"; ma=86400');
  expect(text).toMatch(/2 +TCP \+ TLS .*HPACK.*RFC 9113/);
  expect(text).toMatch(/3 +QUIC .*UDP .*QPACK.*RFC 9114/);
  expect(text).toContain(lang === "km" ? "បានព្រមព្រៀង" : "negotiated");
  if (lang === "km")
    expect(text).not.toMatch(
      /Transport|binary frames|advertised|response status line|Evidence|Findings|Versions at a glance|Check it locally|needs a curl/,
    );
});
