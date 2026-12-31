/* Khmer mode: the fixed English words and sentences in the security reports are Khmer; keys, codes and English output stay as they are. */
import { afterEach, describe, expect, it } from "vitest";
import { webcrypto } from "node:crypto";
import { loadCategoryEngines } from "@/tools/client";
import { secKhText } from "../core/kh";

const KHMER = /[\u1780-\u17ff]/;
const setLang = (l: string) => document.documentElement.setAttribute("lang", l);
const run = async (slug: string, options: Record<string, unknown>, files: File[] = []) => {
  (globalThis as { crypto?: unknown }).crypto ??= webcrypto;
  const engines = (await loadCategoryEngines("security-privacy-tools")) as unknown as Record<string, (i: unknown) => Promise<any>>;
  const r = await engines[slug]({ options, files });
  return r?.summary ?? r;
};
afterEach(() => setLang("en"));

describe("security tools in Khmer", () => {
  it("translates the strength verdict and the answer of the password calculator", async () => {
    setLang("km");
    const r = await run("password-entropy-crack-time-calculator", { password: "abc" });
    expect(r.strength).toMatch(KHMER);
    expect(r.answer).toMatch(KHMER);
    expect(r.answer).not.toMatch(/bits of entropy|very weak/);
    expect(r.entropyBits).toBe(14.1);
    expect(r.crackTimes[0].attack).toBe("Online, throttled (100 per hour)");
  });

  it("translates the authenticator answer and yes/no, keeping codes and the URI", async () => {
    setLang("km");
    const r = await run("totp-2fa-authenticator-helper", { secret: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", at_time: "59", digits: "8" });
    expect(r.answer).toBe(`កូដបច្ចុប្បន្ន ${r.currentCode}`);
    expect(r.newSecret).toMatch(KHMER);
    expect(r.otpauthUri).toMatch(/^otpauth:\/\/totp\//);
    expect(r.secret).toBe("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
  });

  it("translates the vault mode and the ssh protection flag", async () => {
    setLang("km");
    const v = await run("encrypted-file-vault", { mode: "encrypt", password: "pw", iterations: 100000 }, [
      new File([new Uint8Array([1])], "a.txt"),
    ]);
    expect(v.mode).toMatch(KHMER);
    expect(v.algorithm).toBe("AES-256-GCM");
    const k = await run("ssh-keypair-generator", { type: "ed25519" });
    expect(k.privateKeyProtected).toMatch(KHMER);
    expect(k.publicKey).toMatch(/^ssh-ed25519 /);
  });

  it("leaves English output unchanged", async () => {
    setLang("en");
    const r = await run("password-entropy-crack-time-calculator", { password: "abc" });
    expect(r.answer).toBe("14.1 bits of entropy (very weak)");
    expect(r.strength).toBe("very weak");
    const t = await run("totp-2fa-authenticator-helper", { secret: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", at_time: "59" });
    expect(t.answer).toBe(`Current code ${t.currentCode}`);
    expect(t.newSecret).toBe("no");
    expect(secKhText("Current code 1")).toBe("កូដបច្ចុប្បន្ន 1");
  });
});
