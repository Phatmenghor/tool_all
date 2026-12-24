/* In-memory fake authorization server for the lifecycle simulators. Everything is local: a deterministic clock, a seeded id generator
 * (used ONLY here, never for real keys or tokens) and the public demo HS256 secret. Nothing is sent anywhere. */
import { b64uEncode } from "./bytes";
import { humanDuration, isoUtc, parseDuration, checkClaims } from "./claims";
import { failErr } from "./errors";
import { FX_HS_SECRET } from "./fixtures";
import { parseCompact, signCompact, verifyCompact } from "./jwt";
import type { Jwk } from "./keys";
import { utf8 } from "./bytes";

export const SIM_ISSUER = "https://issuer.example.test";
export const SIM_AUDIENCE = "https://api.example.test";
const SIM_JWK: Jwk = { kty: "oct", k: b64uEncode(utf8(FX_HS_SECRET)) };

/** Seeded PRNG (xmur3 + mulberry32). Deterministic by design so a scenario always tells the same story. */
export function seededRandom(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = Math.imul(h ^ (h >>> 16), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface SimConfig {
  accessTtl: number;
  refreshTtl: number;
  rotate: boolean;
  reuseDetection: boolean;
  seed: string;
  start: number;
  script: string[];
}

export interface TimelineEvent {
  step: number;
  at: string;
  command: string;
  actor: "client" | "authorization-server" | "resource-server";
  outcome: "ok" | "rejected" | "info";
  detail: string;
  data?: Record<string, unknown>;
}

interface RefreshRecord {
  id: string;
  family: string;
  sub: string;
  exp: number;
  used: boolean;
}

const preview = (s: string) => `${s.slice(0, 14)}...`;

export class FakeServer {
  clock: number;
  private rnd: () => number;
  private refresh = new Map<string, RefreshRecord>();
  private denyJti = new Set<string>();
  private deadFamilies = new Set<string>();
  private jtiFamily = new Map<string, string>();
  constructor(private cfg: SimConfig) {
    this.clock = cfg.start;
    this.rnd = seededRandom(cfg.seed);
  }
  private id(bytes = 12): string {
    const b = new Uint8Array(bytes);
    for (let i = 0; i < bytes; i++) b[i] = Math.floor(this.rnd() * 256);
    return b64uEncode(b);
  }
  private async access(sub: string, family: string) {
    const jti = this.id(9);
    const exp = this.clock + this.cfg.accessTtl;
    const payload = {
      iss: SIM_ISSUER,
      sub,
      aud: SIM_AUDIENCE,
      iat: this.clock,
      nbf: this.clock,
      exp,
      jti,
      sid: family,
      scope: "read:profile",
    };
    const token = await signCompact({ alg: "HS256", typ: "at+jwt", kid: "sim-key-1" }, payload, SIM_JWK);
    this.jtiFamily.set(jti, family);
    return { token, jti, exp };
  }
  private newRefresh(sub: string, family: string) {
    const id = this.id(18);
    this.refresh.set(id, { id, family, sub, exp: this.clock + this.cfg.refreshTtl, used: false });
    return id;
  }
  async login(sub: string) {
    const family = this.id(6);
    const a = await this.access(sub, family);
    return { access: a, refresh: this.newRefresh(sub, family), family };
  }
  /** Returns the new pair or a rejection reason. */
  async doRefresh(
    token: string,
  ): Promise<
    | { ok: true; access: Awaited<ReturnType<FakeServer["access"]>>; refresh: string; note: string }
    | { ok: false; reason: string; familyRevoked?: boolean }
  > {
    const r = this.refresh.get(token);
    if (!r) return { ok: false, reason: "invalid_grant: unknown refresh token" };
    if (this.deadFamilies.has(r.family)) return { ok: false, reason: "invalid_grant: the token family was revoked" };
    if (this.clock >= r.exp) return { ok: false, reason: "invalid_grant: the refresh token expired" };
    if (r.used && this.cfg.rotate) {
      if (this.cfg.reuseDetection) {
        this.deadFamilies.add(r.family);
        return {
          ok: false,
          reason: "invalid_grant: refresh token reuse detected, the whole token family was revoked",
          familyRevoked: true,
        };
      }
      const a = await this.access(r.sub, r.family);
      return {
        ok: true,
        access: a,
        refresh: this.newRefresh(r.sub, r.family),
        note: "an already-used refresh token was accepted because reuse detection is OFF (insecure: a stolen token keeps working)",
      };
    }
    const a = await this.access(r.sub, r.family);
    if (!this.cfg.rotate)
      return { ok: true, access: a, refresh: token, note: "rotation is OFF: the same refresh token stays valid until it expires" };
    r.used = true;
    return {
      ok: true,
      access: a,
      refresh: this.newRefresh(r.sub, r.family),
      note: "the old refresh token is now spent and a new one was issued",
    };
  }
  revokeJti(jti: string) {
    this.denyJti.add(jti);
  }
  revokeFamily(family: string) {
    this.deadFamilies.add(family);
  }
  /** What a resource server does with a bearer token: signature, claims, denylist, family. */
  async call(token: string): Promise<{ ok: boolean; reason: string; claims?: Record<string, unknown> }> {
    try {
      const t = parseCompact(token);
      const v = await verifyCompact(t, { keyText: JSON.stringify(SIM_JWK), allowed: ["HS256"] });
      if (!v.verified) return { ok: false, reason: "signature check failed" };
      const failed = checkClaims(t.payload, {
        now: this.clock,
        skew: 0,
        issuer: [SIM_ISSUER],
        audience: [SIM_AUDIENCE],
        requireExp: true,
      }).find((c) => c.status === "fail");
      if (failed) return { ok: false, reason: failed.message };
      const p = t.payload as Record<string, string>;
      if (this.denyJti.has(p.jti)) return { ok: false, reason: "the token id (jti) is on the revocation list" };
      if (this.deadFamilies.has(p.sid)) return { ok: false, reason: "the session (token family) was revoked" };
      return { ok: true, reason: "accepted", claims: { sub: p.sub, jti: p.jti, exp: Number((t.payload as Record<string, number>).exp) } };
    } catch {
      return { ok: false, reason: "the token is malformed" };
    }
  }
}

const COMMANDS = ["login", "wait", "call", "call-old", "refresh", "replay-refresh", "revoke-access", "logout", "introspect"];
export const DEFAULT_SCRIPT = ["login", "call", "wait 10m", "call", "refresh", "call", "replay-refresh", "call", "logout", "call"].join(
  "\n",
);

export function parseScript(text: string): string[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/#.*$/, "").trim())
    .filter(Boolean);
  if (lines.length === 0) failErr("badOption", { name: "script", reason: "write at least one command" });
  if (lines.length > 60) failErr("badOption", { name: "script", reason: "use at most 60 commands" });
  lines.forEach((l, i) => {
    const c = l.split(/\s+/)[0].toLowerCase();
    if (!COMMANDS.includes(c))
      failErr("badOption", { name: "script", reason: `line ${i + 1}: unknown command (use ${COMMANDS.join(", ")})` });
  });
  return lines;
}

/** Runs the script against a fresh fake server and returns the timeline. */
export async function runScenario(cfg: SimConfig) {
  const srv = new FakeServer(cfg);
  const timeline: TimelineEvent[] = [];
  const st = { access: "", accessJti: "", refresh: "", prevRefresh: "", prevAccess: "", family: "" };
  let step = 0;
  const push = (
    command: string,
    actor: TimelineEvent["actor"],
    outcome: TimelineEvent["outcome"],
    detail: string,
    data?: Record<string, unknown>,
  ) =>
    timeline.push({ step: ++step, at: isoUtc(srv.clock) ?? String(srv.clock), command, actor, outcome, detail, ...(data ? { data } : {}) });
  const resource = async (command: string, tok: string, label: string) => {
    if (!tok) return push(command, "client", "info", `no ${label} to send yet`);
    const r = await srv.call(tok);
    push(
      command,
      "resource-server",
      r.ok ? "ok" : "rejected",
      r.ok ? `${label} accepted (401 would be returned otherwise)` : `401 Unauthorized: ${r.reason}`,
      { token: preview(tok) },
    );
  };
  for (const line of cfg.script) {
    const [cmd, ...args] = line.split(/\s+/);
    switch (cmd.toLowerCase()) {
      case "login": {
        const sub = args[0] || "user-1234";
        const r = await srv.login(sub);
        Object.assign(st, {
          access: r.access.token,
          accessJti: r.access.jti,
          refresh: r.refresh,
          prevRefresh: "",
          prevAccess: "",
          family: r.family,
        });
        push(
          line,
          "authorization-server",
          "ok",
          `issued an access token (expires in ${humanDuration(cfg.accessTtl)}) and a refresh token (expires in ${humanDuration(cfg.refreshTtl)})`,
          {
            sub,
            accessJti: r.access.jti,
            accessExp: isoUtc(r.access.exp),
            refreshToken: preview(r.refresh),
          },
        );
        break;
      }
      case "wait": {
        const d = parseDuration(args[0], "script wait");
        if (d < 0 || d > 3650 * 86400) failErr("badOption", { name: "script", reason: "wait must be between 0 and 10 years" });
        srv.clock += d;
        push(line, "client", "info", `time passes: ${humanDuration(d)}`);
        break;
      }
      case "call":
        await resource(line, st.access, "access token");
        break;
      case "call-old":
        await resource(line, st.prevAccess, "previous access token");
        break;
      case "introspect": {
        const r = st.access ? await srv.call(st.access) : { ok: false, reason: "no token" };
        push(line, "authorization-server", "info", `active: ${r.ok}${r.ok ? "" : ` (${r.reason})`}`);
        break;
      }
      case "refresh":
      case "replay-refresh": {
        const tok = cmd.toLowerCase() === "refresh" ? st.refresh : st.prevRefresh;
        if (!tok) {
          push(
            line,
            "client",
            "info",
            cmd.toLowerCase() === "refresh" ? "no refresh token yet" : "no earlier refresh token to replay (run refresh first)",
          );
          break;
        }
        const r = await srv.doRefresh(tok);
        if (!r.ok) {
          push(line, "authorization-server", "rejected", r.reason, r.familyRevoked ? { familyRevoked: true } : undefined);
          break;
        }
        if (cmd.toLowerCase() === "refresh") {
          Object.assign(st, {
            prevAccess: st.access,
            prevRefresh: st.refresh === r.refresh ? "" : st.refresh,
            access: r.access.token,
            accessJti: r.access.jti,
            refresh: r.refresh,
          });
        } else Object.assign(st, { prevAccess: st.access, access: r.access.token, accessJti: r.access.jti });
        push(line, "authorization-server", "ok", `new access token issued; ${r.note}`, {
          accessJti: r.access.jti,
          accessExp: isoUtc(r.access.exp),
          refreshToken: preview(r.refresh),
        });
        break;
      }
      case "revoke-access":
        if (st.accessJti) srv.revokeJti(st.accessJti);
        push(
          line,
          "authorization-server",
          st.accessJti ? "ok" : "info",
          st.accessJti ? `jti ${st.accessJti} added to the revocation list` : "no access token to revoke",
          st.accessJti ? { jti: st.accessJti } : undefined,
        );
        break;
      case "logout":
        if (st.family) srv.revokeFamily(st.family);
        push(
          line,
          "authorization-server",
          st.family ? "ok" : "info",
          st.family ? "the session and every token of its family were revoked" : "no session to end",
        );
        break;
    }
  }
  const ok = timeline.filter((e) => e.outcome === "ok").length;
  const rejected = timeline.filter((e) => e.outcome === "rejected").length;
  return {
    isolation:
      "Simulation only: a fake in-memory authorization server with a fixed public demo key and a deterministic clock. Nothing is sent over the network and no real credentials are involved.",
    issuer: SIM_ISSUER,
    audience: SIM_AUDIENCE,
    config: {
      accessTtl: humanDuration(cfg.accessTtl),
      refreshTtl: humanDuration(cfg.refreshTtl),
      rotateRefreshTokens: cfg.rotate,
      reuseDetection: cfg.reuseDetection,
      seed: cfg.seed,
      start: isoUtc(cfg.start),
    },
    timeline,
    summary: { steps: timeline.length, ok, rejected, endedAt: isoUtc(srv.clock) },
  };
}
