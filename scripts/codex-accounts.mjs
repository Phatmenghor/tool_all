#!/usr/bin/env node
/* Reads every configured Codex profile through the supported app-server interface (account/read, account/rateLimits/read).
 *   node scripts/codex-accounts.mjs          one JSON line per profile (no tokens, e-mail addresses or account ids)
 * Profiles are CODEX_HOME folders: ~/.codex-account-1, -2, -3. Each is queried on its own. Read-only: nothing is consumed. */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";

export const PROFILES = [1, 2, 3].map((n) => ({ id: `codex${n}`, home: `${homedir()}/.codex-account-${n}` }));

/** One short app-server session. Resolves to {auth, plan, workspace, allowed, primary, secondary, reachedType, resetAt, ...} or {auth:false, error}. */
export function readProfile(profile, timeoutMs = 20_000) {
  return new Promise((resolve) => {
    if (!existsSync(`${profile.home}/auth.json`)) return resolve({ id: profile.id, auth: false, error: "no auth.json" });
    const child = spawn("codex", ["app-server"], { env: { ...process.env, CODEX_HOME: profile.home }, stdio: ["pipe", "pipe", "ignore"] });
    let buffer = "";
    let seq = 0;
    const waiting = new Map();
    const done = (value) => { clearTimeout(timer); child.kill(); resolve({ id: profile.id, ...value }); };
    const timer = setTimeout(() => done({ auth: null, error: "timeout" }), timeoutMs);
    child.on("error", (error) => done({ auth: null, error: String(error.message) }));
    child.stdout.on("data", (chunk) => {
      buffer += chunk;
      let at;
      while ((at = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, at);
        buffer = buffer.slice(at + 1);
        try {
          const message = JSON.parse(line);
          if (message.id !== undefined && waiting.has(message.id)) { waiting.get(message.id)(message); waiting.delete(message.id); }
        } catch { /* not a response */ }
      }
    });
    const call = (method, params) => new Promise((ok) => {
      const id = ++seq;
      waiting.set(id, ok);
      child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    });
    (async () => {
      await call("initialize", { clientInfo: { name: "shadowtools-supervisor", version: "1" } });
      child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "initialized" }) + "\n");
      const account = (await call("account/read", { refreshToken: false })).result?.account;
      if (!account) return done({ auth: false, error: "not signed in" });
      const limits = (await call("account/rateLimits/read", null)).result;
      const rate = limits?.rateLimits;
      const primary = rate?.primary;
      const secondary = rate?.secondary;
      const reached = rate?.rateLimitReachedType ?? null;
      const allowed = limits?.ordinaryUsageAllowed;
      // when blocked, retry at the reset of the window that is full; otherwise there is nothing to wait for
      const blocking = [primary, secondary].filter((w) => w && w.usedPercent >= 98).map((w) => w.resetsAt);
      done({
        auth: true, plan: account.planType ?? null, workspace: account.workspaceName ?? null,
        allowed: allowed === undefined ? null : allowed, reachedType: reached,
        usedPrimary: primary?.usedPercent ?? null, usedSecondary: secondary?.usedPercent ?? null,
        resetsPrimary: primary?.resetsAt ?? null, resetsSecondary: secondary?.resetsAt ?? null,
        credits: rate?.credits ? { has: rate.credits.hasCredits, unlimited: rate.credits.unlimited } : null,
        retryAt: allowed === false || reached ? (blocking.length ? Math.max(...blocking) : (primary?.resetsAt ?? null)) : null,
      });
    })().catch((error) => done({ auth: null, error: String(error.message ?? error) }));
  });
}

export const readAll = () => Promise.all(PROFILES.map((p) => readProfile(p)));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const r of await readAll()) console.log(JSON.stringify(r));
}
