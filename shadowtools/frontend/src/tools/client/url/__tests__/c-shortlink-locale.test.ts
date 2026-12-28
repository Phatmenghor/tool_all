/* Samples of the manage tools send no request; link and rate limit errors follow the page language. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Opts } from "../../shared/opts";
import { TextOut } from "../../shared/report";

const api = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn(), delete: vi.fn() }));
vi.mock("@/utils/axios", () => ({ axiosClient: api }));

import { shortlinkTools } from "../tools/shortlink";
import { networkTools } from "../tools/network";

const run = async (slug: string, options: Record<string, unknown>, input: string) =>
  (await { ...shortlinkTools, ...networkTools }[slug].run(new Opts(options), input)) as unknown;
const fail = (status: number, errorCode: string) =>
  Object.assign(new Error("x"), { response: { status, data: { message: "Server says slow down.", data: { errorCode } } } });
const KHMER = /[ក-៿]/;
const setLang = (lang: string) => vi.stubGlobal("document", { documentElement: { lang } });
const MANAGE = ["short-url-management", "short-url-click-analytics", "short-url-expiration-checker"];

beforeEach(() => {
  api.post.mockReset();
  api.get.mockReset();
  api.delete.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

describe("samples of the manage tools", () => {
  for (const slug of MANAGE)
    it(`${slug}: both samples explain the steps and send nothing`, async () => {
      for (const lang of ["en", "km"]) {
        setLang(lang);
        for (const { input, ...options } of shortlinkTools[slug].samples) {
          const r = await run(slug, options, String(input));
          expect(r).toBeInstanceOf(TextOut);
          const text = (r as TextOut).text;
          expect(text).toContain("manage token");
          if (lang === "km") expect(text).toMatch(KHMER);
          else {
            expect(text).toContain("No request was sent");
            expect(text).not.toMatch(KHMER);
          }
          expect(text).not.toMatch(/totalClicks|aB3xY9/);
        }
      }
      expect(api.get).not.toHaveBeenCalled();
      expect(api.delete).not.toHaveBeenCalled();
    });

  it("a sample with the delete switches on still deletes nothing", async () => {
    await run("short-url-management", { manageToken: "token-from-creation", delete: true, confirmDelete: true }, "aB3xY9");
    expect(api.delete).not.toHaveBeenCalled();
  });
});

describe("error language", () => {
  it("explains a missing expiry and deletion confirmation in the page language before sending a request", async () => {
    for (const [lang, expiry, confirmation] of [
      ["en", "enter a date and time", "confirm permanent deletion"],
      ["km", "បញ្ចូលកាលបរិច្ឆេទ និងម៉ោង", "បញ្ជាក់ការលុបជាអចិន្ត្រៃយ៍"],
    ]) {
      setLang(lang);
      await expect(run("expiring-short-url-generator", {}, "https://example.com")).rejects.toThrow(expiry);
      await expect(run("short-url-management", { manageToken: "real", delete: true }, "abc123")).rejects.toThrow(confirmation);
    }
    expect(api.post).not.toHaveBeenCalled();
    expect(api.delete).not.toHaveBeenCalled();
  });

  for (const [code, status, english] of [
    ["LINK_NOT_FOUND", 404, "No short link with this code"],
    ["RATE_LIMITED", 429, "Too many requests"],
  ] as const)
    it(`${code} of a short link follows the page language`, async () => {
      api.get.mockRejectedValue(fail(status, code));
      setLang("en");
      await expect(run("short-url-management", { manageToken: "real" }, "abc123")).rejects.toMatchObject({
        code,
        message: expect.stringContaining(english),
      });
      setLang("km");
      const e = (await run("short-url-management", { manageToken: "real" }, "abc123").catch((x) => x)) as Error;
      expect(e.message.startsWith(`${code}: `)).toBe(true);
      expect(e.message).toMatch(KHMER);
      expect(e.message).not.toContain(english);
    });

  it("RATE_LIMITED of a network check is Khmer and not reported as invalid input", async () => {
    api.post.mockRejectedValue(fail(429, "RATE_LIMITED"));
    for (const slug of ["url-redirect-checker", "url-response-size-checker"]) {
      setLang("km");
      const e = (await run(slug, {}, "https://example.com/").catch((x) => x)) as Error & { code: string };
      expect(e.code).toBe("RATE_LIMITED");
      expect(e.message).toMatch(KHMER);
      expect(e.message).not.toContain("Server says");
      setLang("en");
      await expect(run(slug, {}, "https://example.com/")).rejects.toThrow("RATE_LIMITED: Too many requests");
    }
  });
});
