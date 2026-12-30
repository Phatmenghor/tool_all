/* Webhook helpers: HMAC signing and verification of the documented provider schemes (GitHub, GitLab, Stripe, Slack, generic), provider event
 * templates, captured-request parsing, an in-memory session list and the honest "what a real receiver needs" texts. A browser cannot receive
 * inbound HTTP: everything here works on requests that are built locally or pasted by the user. */
import { parseCurl, parseHttpMessage, type HeaderPair } from "./request";
import { fail, pick, type Pair } from "./spec";

// ------------------------------------------------------------------ bytes, HMAC, constant-time compare

const enc = new TextEncoder();
export type HmacAlg = "sha1" | "sha256" | "sha384" | "sha512";
const SUBTLE: Record<HmacAlg, string> = { sha1: "SHA-1", sha256: "SHA-256", sha384: "SHA-384", sha512: "SHA-512" };
export const HMAC_ALGS: readonly HmacAlg[] = ["sha256", "sha1", "sha384", "sha512"];

export const toHex = (b: Uint8Array): string => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
export const toB64 = (b: Uint8Array): string => btoa(String.fromCharCode(...b));
export const toB64Url = (b: Uint8Array): string => toB64(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export function fromHex(s: string): Uint8Array | null {
  return /^([0-9a-fA-F]{2})*$/.test(s) ? Uint8Array.from(s.match(/../g) ?? [], (h) => parseInt(h, 16)) : null;
}
export function fromB64(s: string): Uint8Array | null {
  try {
    const t = s.replace(/-/g, "+").replace(/_/g, "/");
    return Uint8Array.from(atob(t + "=".repeat((4 - (t.length % 4)) % 4)), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

const toBuf = (u: Uint8Array): ArrayBuffer => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;

/** HMAC through the browser's Web Crypto (crypto.subtle). */
export async function hmacBytes(alg: HmacAlg, key: string | Uint8Array, data: string | Uint8Array): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey(
    "raw",
    toBuf(typeof key === "string" ? enc.encode(key) : key),
    { name: "HMAC", hash: SUBTLE[alg] },
    false,
    ["sign"],
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, toBuf(typeof data === "string" ? enc.encode(data) : data)));
}
export const hmacHex = async (alg: HmacAlg, key: string | Uint8Array, data: string | Uint8Array): Promise<string> =>
  toHex(await hmacBytes(alg, key, data));

/** Constant-time comparison of two strings (UTF-8 bytes): no early exit, the length is folded into the result. */
export function timingSafeEqual(a: string, b: string): boolean {
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

// ------------------------------------------------------------------ deterministic random

export function hashSeed(s: string): number {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
export function rng(seed: string | number): () => number {
  let a = typeof seed === "number" ? seed >>> 0 : hashSeed(seed);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const randHex = (r: () => number, n: number): string => Array.from({ length: n }, () => Math.floor(r() * 16).toString(16)).join("");
export const randAlnum = (r: () => number, n: number): string =>
  Array.from({ length: n }, () => "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"[Math.floor(r() * 62)]).join("");
export const uuidOf = (r: () => number): string =>
  `${randHex(r, 8)}-${randHex(r, 4)}-4${randHex(r, 3)}-a${randHex(r, 3)}-${randHex(r, 12)}`;

// ------------------------------------------------------------------ providers

export type Provider = "generic" | "github" | "gitlab" | "stripe" | "slack" | "discord";
export const PROVIDERS: readonly Provider[] = ["generic", "github", "gitlab", "stripe", "slack", "discord"];
export const DEFAULT_TS = 1700000000;

export interface Delivery {
  provider: Provider;
  event: string;
  body: string;
  headers: HeaderPair[];
  /** Human readable explanation of how the signature was computed. */
  steps: string[];
}

export interface GenericScheme {
  header: string;
  alg: HmacAlg;
  encoding: "hex" | "base64" | "base64url";
  prefix: string;
  /** Sign `timestamp.body` and send the timestamp header. */
  withTimestamp: boolean;
  timestampHeader: string;
}
export const GENERIC_DEFAULT: GenericScheme = {
  header: "X-Webhook-Signature",
  alg: "sha256",
  encoding: "hex",
  prefix: "sha256=",
  withTimestamp: false,
  timestampHeader: "X-Webhook-Timestamp",
};

const encodeSig = (b: Uint8Array, e: GenericScheme["encoding"]): string =>
  e === "hex" ? toHex(b) : e === "base64" ? toB64(b) : toB64Url(b);

export const getH = (headers: HeaderPair[], name: string): string | undefined =>
  headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value;

/** The signature headers a provider sends for a body (Stripe and Slack also carry the timestamp). */
export async function signHeaders(
  provider: Provider,
  secret: string,
  body: string,
  ts: number,
  g: GenericScheme = GENERIC_DEFAULT,
): Promise<{ headers: HeaderPair[]; steps: string[] }> {
  if (!secret) return { headers: [], steps: ["No secret given: the request is not signed."] };
  switch (provider) {
    case "github": {
      const hex = await hmacHex("sha256", secret, body);
      return {
        headers: [{ name: "X-Hub-Signature-256", value: `sha256=${hex}` }],
        steps: ['X-Hub-Signature-256 = "sha256=" + hex(HMAC-SHA256(secret, raw body))'],
      };
    }
    case "gitlab":
      return {
        headers: [{ name: "X-Gitlab-Token", value: secret }],
        steps: ["GitLab does not sign: it sends the secret token you configured in X-Gitlab-Token; compare it in constant time."],
      };
    case "stripe": {
      const hex = await hmacHex("sha256", secret, `${ts}.${body}`);
      return {
        headers: [{ name: "Stripe-Signature", value: `t=${ts},v1=${hex}` }],
        steps: [
          'signed_payload = timestamp + "." + raw body',
          "v1 = hex(HMAC-SHA256(endpoint secret, signed_payload))",
          "Stripe-Signature = t=<timestamp>,v1=<v1>",
        ],
      };
    }
    case "slack": {
      const hex = await hmacHex("sha256", secret, `v0:${ts}:${body}`);
      return {
        headers: [
          { name: "X-Slack-Signature", value: `v0=${hex}` },
          { name: "X-Slack-Request-Timestamp", value: String(ts) },
        ],
        steps: [
          'basestring = "v0:" + timestamp + ":" + raw body',
          'X-Slack-Signature = "v0=" + hex(HMAC-SHA256(signing secret, basestring))',
        ],
      };
    }
    case "discord":
      return {
        headers: [],
        steps: [
          "Discord incoming webhooks are not signed: the secret is the token inside the URL. (Discord interactions use Ed25519, which this tool does not implement.)",
        ],
      };
    default: {
      const msg = g.withTimestamp ? `${ts}.${body}` : body;
      const sig = `${g.prefix}${encodeSig(await hmacBytes(g.alg, secret, msg), g.encoding)}`;
      const headers = [{ name: g.header, value: sig }];
      if (g.withTimestamp) headers.push({ name: g.timestampHeader, value: String(ts) });
      return {
        headers,
        steps: [
          `message = ${g.withTimestamp ? 'timestamp + "." + raw body' : "raw body"}`,
          `${g.header} = "${g.prefix}" + ${g.encoding}(HMAC-${g.alg.toUpperCase()}(secret, message))`,
        ],
      };
    }
  }
}

// ------------------------------------------------------------------ event templates

type Rng = () => number;
export interface EventDef {
  headers: (r: Rng, ts: number) => HeaderPair[];
  payload: (r: Rng, ts: number) => Record<string, unknown>;
}

const gh = (r: Rng) => {
  const login = "octocat";
  const repoId = 1000 + Math.floor(r() * 9000);
  return {
    repository: {
      id: repoId,
      name: "hello-world",
      full_name: `${login}/hello-world`,
      private: false,
      html_url: `https://github.com/${login}/hello-world`,
      default_branch: "main",
    },
    sender: { login, id: 583231, type: "User", html_url: `https://github.com/${login}` },
  };
};
const ghHeaders =
  (event: string) =>
  (r: Rng): HeaderPair[] => [
    { name: "User-Agent", value: "GitHub-Hookshot/044aadd" },
    { name: "X-GitHub-Event", value: event },
    { name: "X-GitHub-Delivery", value: uuidOf(r) },
    { name: "X-GitHub-Hook-ID", value: String(100000000 + Math.floor(r() * 900000)) },
  ];
const glHeaders = (event: string) => (): HeaderPair[] => [
  { name: "User-Agent", value: "GitLab/16.0.0" },
  { name: "X-Gitlab-Event", value: event },
];
const stripeHeaders = (): HeaderPair[] => [{ name: "User-Agent", value: "Stripe/1.0 (+https://stripe.com/docs/webhooks)" }];
const stripeEvent = (type: string, object: (r: Rng, ts: number) => Record<string, unknown>) => (r: Rng, ts: number) => ({
  id: `evt_${randAlnum(r, 24)}`,
  object: "event",
  api_version: "2023-10-16",
  created: ts,
  livemode: false,
  pending_webhooks: 1,
  request: { id: `req_${randAlnum(r, 14)}`, idempotency_key: uuidOf(r) },
  type,
  data: { object: object(r, ts) },
});

export const EVENTS: Record<Provider, Record<string, EventDef>> = {
  github: {
    ping: {
      headers: ghHeaders("ping"),
      payload: (r) => ({
        zen: "Keep it logically awesome.",
        hook_id: 100000000,
        hook: { type: "Repository", active: true, events: ["push"], config: { content_type: "json", insecure_ssl: "0" } },
        ...gh(r),
      }),
    },
    push: {
      headers: ghHeaders("push"),
      payload: (r) => ({
        ref: "refs/heads/main",
        before: randHex(r, 40),
        after: randHex(r, 40),
        created: false,
        deleted: false,
        forced: false,
        commits: [
          {
            id: randHex(r, 40),
            message: "Fix typo in README",
            timestamp: "2024-01-15T10:00:00Z",
            author: { name: "Mona Lisa", email: "mona@example.com" },
          },
        ],
        head_commit: { id: randHex(r, 40), message: "Fix typo in README" },
        pusher: { name: "octocat" },
        ...gh(r),
      }),
    },
    pull_request: {
      headers: ghHeaders("pull_request"),
      payload: (r) => ({
        action: "opened",
        number: 7,
        pull_request: {
          id: 2000 + Math.floor(r() * 900),
          number: 7,
          state: "open",
          title: "Add webhook docs",
          user: { login: "octocat" },
          head: { ref: "docs", sha: randHex(r, 40) },
          base: { ref: "main" },
          merged: false,
          draft: false,
        },
        ...gh(r),
      }),
    },
    issues: {
      headers: ghHeaders("issues"),
      payload: (r) => ({
        action: "opened",
        issue: { number: 12, title: "Webhook delivery fails", state: "open", user: { login: "octocat" }, labels: [{ name: "bug" }] },
        ...gh(r),
      }),
    },
    release: {
      headers: ghHeaders("release"),
      payload: (r) => ({ action: "published", release: { tag_name: "v1.2.0", name: "1.2.0", draft: false, prerelease: false }, ...gh(r) }),
    },
  },
  gitlab: {
    "Push Hook": {
      headers: glHeaders("Push Hook"),
      payload: (r) => ({
        object_kind: "push",
        event_name: "push",
        ref: "refs/heads/main",
        before: randHex(r, 40),
        after: randHex(r, 40),
        user_name: "Mona Lisa",
        project: { id: 15, name: "hello-world", web_url: "https://gitlab.example.com/group/hello-world", default_branch: "main" },
        commits: [{ id: randHex(r, 40), message: "Fix typo", author: { name: "Mona Lisa" } }],
        total_commits_count: 1,
      }),
    },
    "Merge Request Hook": {
      headers: glHeaders("Merge Request Hook"),
      payload: (r) => ({
        object_kind: "merge_request",
        event_type: "merge_request",
        user: { name: "Mona Lisa" },
        project: { id: 15, name: "hello-world" },
        object_attributes: {
          iid: 3,
          title: "Add webhook docs",
          state: "opened",
          action: "open",
          source_branch: "docs",
          target_branch: "main",
          last_commit: { id: randHex(r, 40) },
        },
      }),
    },
    "Issue Hook": {
      headers: glHeaders("Issue Hook"),
      payload: () => ({
        object_kind: "issue",
        event_type: "issue",
        user: { name: "Mona Lisa" },
        project: { id: 15, name: "hello-world" },
        object_attributes: { iid: 12, title: "Webhook delivery fails", state: "opened", action: "open" },
      }),
    },
    "Pipeline Hook": {
      headers: glHeaders("Pipeline Hook"),
      payload: () => ({
        object_kind: "pipeline",
        object_attributes: { id: 31, ref: "main", status: "success", duration: 62 },
        project: { id: 15, name: "hello-world" },
      }),
    },
  },
  stripe: {
    "payment_intent.succeeded": {
      headers: stripeHeaders,
      payload: stripeEvent("payment_intent.succeeded", (r) => ({
        id: `pi_${randAlnum(r, 24)}`,
        object: "payment_intent",
        amount: 2000,
        currency: "usd",
        status: "succeeded",
        customer: `cus_${randAlnum(r, 14)}`,
        metadata: { order_id: "1001" },
      })),
    },
    "payment_intent.created": {
      headers: stripeHeaders,
      payload: stripeEvent("payment_intent.created", (r) => ({
        id: `pi_${randAlnum(r, 24)}`,
        object: "payment_intent",
        amount: 2000,
        currency: "usd",
        status: "requires_payment_method",
      })),
    },
    "charge.succeeded": {
      headers: stripeHeaders,
      payload: stripeEvent("charge.succeeded", (r) => ({
        id: `ch_${randAlnum(r, 24)}`,
        object: "charge",
        amount: 2000,
        currency: "usd",
        paid: true,
        status: "succeeded",
      })),
    },
    "customer.created": {
      headers: stripeHeaders,
      payload: stripeEvent("customer.created", (r) => ({
        id: `cus_${randAlnum(r, 14)}`,
        object: "customer",
        email: "jenny.rosen@example.com",
        name: "Jenny Rosen",
      })),
    },
    "invoice.paid": {
      headers: stripeHeaders,
      payload: stripeEvent("invoice.paid", (r) => ({
        id: `in_${randAlnum(r, 24)}`,
        object: "invoice",
        amount_paid: 4900,
        currency: "usd",
        status: "paid",
      })),
    },
    "checkout.session.completed": {
      headers: stripeHeaders,
      payload: stripeEvent("checkout.session.completed", (r) => ({
        id: `cs_test_${randAlnum(r, 40)}`,
        object: "checkout.session",
        mode: "payment",
        payment_status: "paid",
        amount_total: 2000,
        currency: "usd",
      })),
    },
  },
  slack: {
    url_verification: {
      headers: () => [{ name: "User-Agent", value: "Slackbot 1.0 (+https://api.slack.com/robots)" }],
      payload: (r) => ({ token: randAlnum(r, 24), challenge: randAlnum(r, 40), type: "url_verification" }),
    },
    message: {
      headers: () => [{ name: "User-Agent", value: "Slackbot 1.0 (+https://api.slack.com/robots)" }],
      payload: (r, ts) => ({
        token: randAlnum(r, 24),
        team_id: "T061EG9R6",
        api_app_id: "A0PNCHHK2",
        event: { type: "message", channel: "C024BE91L", user: "U2147483697", text: "Hello world", ts: `${ts}.000200` },
        type: "event_callback",
        event_id: `Ev${randAlnum(r, 10).toUpperCase()}`,
        event_time: ts,
      }),
    },
    app_mention: {
      headers: () => [{ name: "User-Agent", value: "Slackbot 1.0 (+https://api.slack.com/robots)" }],
      payload: (r, ts) => ({
        token: randAlnum(r, 24),
        team_id: "T061EG9R6",
        api_app_id: "A0PNCHHK2",
        event: { type: "app_mention", channel: "C024BE91L", user: "U2147483697", text: "<@U0LAN0Z89> status?", ts: `${ts}.000300` },
        type: "event_callback",
        event_id: `Ev${randAlnum(r, 10).toUpperCase()}`,
        event_time: ts,
      }),
    },
  },
  discord: {
    message: { headers: () => [], payload: () => ({ content: "Deployment finished", username: "Deploy Bot" }) },
    embed: {
      headers: () => [],
      payload: () => ({
        username: "Deploy Bot",
        embeds: [
          {
            title: "Build #42 passed",
            description: "All 128 tests passed.",
            color: 5763719,
            fields: [
              { name: "Branch", value: "main", inline: true },
              { name: "Duration", value: "62s", inline: true },
            ],
            timestamp: "2024-01-15T10:00:00.000Z",
          },
        ],
      }),
    },
  },
  generic: {
    "order.created": {
      headers: (r) => [{ name: "X-Webhook-Id", value: uuidOf(r) }],
      payload: (r, ts) => ({
        id: `evt_${randAlnum(r, 12)}`,
        type: "order.created",
        created: ts,
        data: { order_id: 1001, total: 42.5, currency: "USD" },
      }),
    },
    "user.updated": {
      headers: (r) => [{ name: "X-Webhook-Id", value: uuidOf(r) }],
      payload: (r, ts) => ({
        id: `evt_${randAlnum(r, 12)}`,
        type: "user.updated",
        created: ts,
        data: { user_id: 77, changes: { email: "new@example.com" } },
      }),
    },
    ping: {
      headers: (r) => [{ name: "X-Webhook-Id", value: uuidOf(r) }],
      payload: (_r, ts) => ({ type: "ping", created: ts, message: "test delivery" }),
    },
  },
};

export const eventNames = (p: Provider): string[] => Object.keys(EVENTS[p]);
export const defaultEvent = (p: Provider): string => eventNames(p)[0];

export function eventFor(p: Provider, name: string): EventDef {
  const e = EVENTS[p][name];
  if (!e)
    return fail(
      "UNKNOWN_EVENT",
      ["Unknown {provider} event {name}. Available: {list}.", "មិនស្គាល់ event {name} របស់ {provider}។ មាន៖ {list}។"],
      { provider: p, name, list: eventNames(p).join(", ") },
    );
  return e;
}

/** Builds a complete delivery (body, headers, signature) from a provider template or a given body. */
export async function buildDelivery(i: {
  provider: Provider;
  event?: string;
  secret?: string;
  seed?: string;
  ts?: number;
  body?: string;
  generic?: GenericScheme;
}): Promise<Delivery> {
  const event = i.event || defaultEvent(i.provider);
  const def = eventFor(i.provider, event);
  const r = rng(`${i.seed ?? "1"}:${i.provider}:${event}`);
  const ts = i.ts ?? DEFAULT_TS;
  const body = i.body && i.body.trim() ? i.body : JSON.stringify(def.payload(r, ts));
  const base = def.headers(r, ts);
  const ct = { name: "Content-Type", value: "application/json" };
  const sig = await signHeaders(i.provider, i.secret ?? "", body, ts, i.generic);
  const extra: HeaderPair[] = i.provider === "generic" ? [{ name: "X-Webhook-Event", value: event }] : [];
  return { provider: i.provider, event, body, headers: [...base, ...extra, ct, ...sig.headers], steps: sig.steps };
}

// ------------------------------------------------------------------ verification

export interface Check {
  name: string;
  ok: boolean;
  detail: string;
}
export interface Verification {
  provider: Provider;
  valid: boolean;
  checks: Check[];
}

export function detectProvider(headers: HeaderPair[]): Provider {
  if (getH(headers, "X-GitHub-Event") || getH(headers, "X-Hub-Signature-256") || getH(headers, "X-Hub-Signature")) return "github";
  if (getH(headers, "X-Gitlab-Event") || getH(headers, "X-Gitlab-Token")) return "gitlab";
  if (getH(headers, "Stripe-Signature")) return "stripe";
  if (getH(headers, "X-Slack-Signature")) return "slack";
  return "generic";
}

export interface VerifyIn {
  provider: Provider;
  headers: HeaderPair[];
  body: string;
  secret: string;
  /** Unix seconds; the clock used for the replay window. */
  now: number;
  toleranceSec: number;
  generic?: GenericScheme;
}

export async function verifyDelivery(i: VerifyIn): Promise<Verification> {
  const checks: Check[] = [];
  const add = (name: string, ok: boolean, detail: string) => checks.push({ name, ok, detail });
  const p = i.provider;
  const g = i.generic ?? GENERIC_DEFAULT;
  if (!i.secret) {
    add("secret", false, "No secret was given, so the signature cannot be checked.");
    return { provider: p, valid: false, checks };
  }
  const window = (ts: number): void => {
    const age = i.now - ts;
    add(
      "replay window",
      Math.abs(age) <= i.toleranceSec,
      `timestamp ${ts} is ${age >= 0 ? `${age} s old` : `${-age} s in the future`}; tolerance ${i.toleranceSec} s`,
    );
  };
  if (p === "github") {
    const h256 = getH(i.headers, "X-Hub-Signature-256");
    const h1 = getH(i.headers, "X-Hub-Signature");
    if (!h256 && !h1) add("header", false, "Neither X-Hub-Signature-256 nor X-Hub-Signature is present.");
    if (h256) {
      add("format", /^sha256=[0-9a-f]{64}$/i.test(h256), 'expected "sha256=" followed by 64 hex characters');
      const exp = `sha256=${await hmacHex("sha256", i.secret, i.body)}`;
      add("signature (sha256)", timingSafeEqual(h256.toLowerCase(), exp), "HMAC-SHA256 of the raw body compared in constant time");
    } else if (h1) {
      const exp = `sha1=${await hmacHex("sha1", i.secret, i.body)}`;
      add("signature (legacy sha1)", timingSafeEqual(h1.toLowerCase(), exp), "X-Hub-Signature uses SHA-1; prefer X-Hub-Signature-256");
    }
  } else if (p === "gitlab") {
    const t = getH(i.headers, "X-Gitlab-Token");
    add("header", !!t, "X-Gitlab-Token present");
    add("token", !!t && timingSafeEqual(t, i.secret), "token equals the configured secret (constant time); GitLab does not sign the body");
  } else if (p === "stripe") {
    const h = getH(i.headers, "Stripe-Signature");
    if (!h) add("header", false, "Stripe-Signature is missing.");
    else {
      const parts = h.split(",").map((x) => x.trim().split("=") as [string, string]);
      const t = parts.find(([k]) => k === "t")?.[1];
      const v1 = parts.filter(([k]) => k === "v1").map(([, v]) => v);
      add("format", !!t && /^\d+$/.test(t) && v1.length > 0, "needs t=<unix seconds> and at least one v1=<hex>");
      if (t && /^\d+$/.test(t)) {
        window(Number(t));
        const exp = await hmacHex("sha256", i.secret, `${t}.${i.body}`);
        add(
          "signature (v1)",
          v1.some((v) => timingSafeEqual(v.toLowerCase(), exp)),
          'HMAC-SHA256 of timestamp + "." + raw body, any v1 may match',
        );
      }
    }
  } else if (p === "slack") {
    const sig = getH(i.headers, "X-Slack-Signature");
    const ts = getH(i.headers, "X-Slack-Request-Timestamp");
    add("headers", !!sig && !!ts, "X-Slack-Signature and X-Slack-Request-Timestamp present");
    if (sig && ts && /^\d+$/.test(ts)) {
      window(Number(ts));
      const exp = `v0=${await hmacHex("sha256", i.secret, `v0:${ts}:${i.body}`)}`;
      add("signature (v0)", timingSafeEqual(sig.toLowerCase(), exp), 'HMAC-SHA256 of "v0:" + timestamp + ":" + raw body');
    }
  } else if (p === "discord") {
    add(
      "signature",
      false,
      "Discord incoming webhooks carry no signature (the URL token is the secret); interaction endpoints use Ed25519, not supported here.",
    );
  } else {
    const sig = getH(i.headers, g.header);
    add("header", !!sig, `${g.header} present`);
    let msg = i.body;
    if (g.withTimestamp) {
      const ts = getH(i.headers, g.timestampHeader);
      add("timestamp header", !!ts && /^\d+$/.test(ts), `${g.timestampHeader} present`);
      if (ts && /^\d+$/.test(ts)) {
        window(Number(ts));
        msg = `${ts}.${i.body}`;
      }
    }
    if (sig) {
      const exp = `${g.prefix}${encodeSig(await hmacBytes(g.alg, i.secret, msg), g.encoding)}`;
      add(
        "signature",
        timingSafeEqual(g.encoding === "hex" ? sig.toLowerCase() : sig, g.encoding === "hex" ? exp.toLowerCase() : exp),
        `HMAC-${g.alg.toUpperCase()} ${g.encoding} compared in constant time`,
      );
    }
  }
  return { provider: p, valid: checks.every((c) => c.ok), checks };
}

/** Tries the usual causes of a signature that "almost" matches and reports the first variant that does. */
export async function diagnoseHmac(i: {
  alg: HmacAlg;
  secret: string;
  body: string;
  expected: string;
  encoding: "hex" | "base64" | "base64url";
  prefix: string;
}): Promise<{ matched: string | null; tried: string[] }> {
  const tried: string[] = [];
  const exp = i.prefix && i.expected.startsWith(i.prefix) ? i.expected.slice(i.prefix.length) : i.expected;
  const norm = (s: string) => (i.encoding === "hex" ? s.toLowerCase() : s);
  const secrets: [string, string | Uint8Array][] = [["secret as typed", i.secret]];
  if (i.secret !== i.secret.trim()) secrets.push(["secret without surrounding whitespace", i.secret.trim()]);
  const stripped = i.secret.replace(/^whsec_/, "");
  if (stripped !== i.secret) {
    const d = fromB64(stripped);
    if (d) secrets.push(["secret after removing whsec_ and Base64-decoding", d]);
  }
  const hexKey = fromHex(i.secret);
  if (hexKey && hexKey.length) secrets.push(["secret decoded from hex", hexKey]);
  const bodies: [string, string][] = [["body as given", i.body]];
  if (i.body.endsWith("\n")) bodies.push(["body without the trailing newline", i.body.replace(/\r?\n$/, "")]);
  else bodies.push(["body with a trailing newline added", i.body + "\n"]);
  if (i.body.includes("\r\n")) bodies.push(["body with CRLF changed to LF", i.body.replace(/\r\n/g, "\n")]);
  try {
    bodies.push(["body re-serialized as compact JSON", JSON.stringify(JSON.parse(i.body))]);
    bodies.push(["body re-serialized as 2-space JSON", JSON.stringify(JSON.parse(i.body), null, 2)]);
  } catch {
    /* not JSON */
  }
  for (const [sl, key] of secrets)
    for (const [bl, b] of bodies) {
      const label = `${sl}; ${bl}`;
      tried.push(label);
      const got = encodeSig(await hmacBytes(i.alg, key, b), i.encoding);
      if (timingSafeEqual(norm(got), norm(exp))) return { matched: label, tried };
    }
  return { matched: null, tried };
}

// ------------------------------------------------------------------ captured requests and the session list

export interface Capture {
  method: string;
  url: string;
  headers: HeaderPair[];
  body: string;
  source: "http" | "curl";
}

/** A pasted capture: a raw HTTP request (the body is kept byte for byte) or a cURL command. */
export function parseCapture(text: string): Capture {
  const t = text.replace(/^\uFEFF/, "");
  if (/^\s*(\$\s*)?(sudo\s+)?(\S*\/)?curl(\.exe)?\s/i.test(t)) {
    const s = parseCurl(t.trim());
    const ct = s.headers.some((h) => h.name.toLowerCase() === "content-type");
    return {
      method: s.method,
      url: s.url,
      headers: ct || s.body.kind !== "json" ? s.headers : [...s.headers, { name: "Content-Type", value: "application/json" }],
      body: s.body.text ?? "",
      source: "curl",
    };
  }
  const m = parseHttpMessage(t);
  if (m.kind !== "request")
    return fail("NOT_REQUEST", [
      "That is an HTTP response; paste the request your endpoint received.",
      "នោះជាចម្លើយ HTTP សូមបិទភ្ជាប់សំណើដែល endpoint របស់អ្នកទទួលបាន។",
    ]);
  const host = getH(m.headers, "Host");
  return {
    method: m.method ?? "POST",
    url: /^https?:/i.test(m.target ?? "") ? m.target! : `${host ? `https://${host}` : ""}${m.target ?? "/"}`,
    headers: m.headers,
    body: m.body,
    source: "http",
  };
}

export interface SessionEntry {
  id: string;
  at: number;
  provider: Provider;
  method: string;
  path: string;
  bytes: number;
  signature: "valid" | "invalid" | "not-checked";
  event: string;
  deliveryId: string;
}

const SESSION: SessionEntry[] = [];
export const SESSION_MAX = 50;
export const sessionEntries = (): SessionEntry[] => [...SESSION];
export function sessionClear(): void {
  SESSION.length = 0;
}
export function sessionAdd(c: Capture, extra: { signature: SessionEntry["signature"]; provider: Provider }): SessionEntry {
  const id = hashSeed(`${c.method}|${c.url}|${c.headers.map((h) => `${h.name}:${h.value}`).join("|")}|${c.body}`)
    .toString(16)
    .padStart(8, "0");
  const { event, deliveryId } = describeEvent(c, extra.provider);
  let path = c.url;
  try {
    path = new URL(c.url, "https://x.invalid").pathname;
  } catch {
    /* keep */
  }
  const entry: SessionEntry = {
    id,
    at: SESSION.length + 1,
    provider: extra.provider,
    method: c.method,
    path,
    bytes: new TextEncoder().encode(c.body).length,
    signature: extra.signature,
    event,
    deliveryId,
  };
  const i = SESSION.findIndex((e) => e.id === id);
  if (i >= 0) SESSION[i] = { ...entry, at: SESSION[i].at };
  else {
    SESSION.push(entry);
    if (SESSION.length > SESSION_MAX) SESSION.shift();
  }
  return entry;
}

/** Event name and delivery id as the provider documents them. */
export function describeEvent(c: Capture, p: Provider): { event: string; deliveryId: string } {
  let j: Record<string, unknown> | null = null;
  try {
    const v = JSON.parse(c.body);
    if (v && typeof v === "object" && !Array.isArray(v)) j = v as Record<string, unknown>;
  } catch {
    /* not JSON */
  }
  const str = (v: unknown): string => (typeof v === "string" || typeof v === "number" ? String(v) : "");
  if (p === "github") return { event: getH(c.headers, "X-GitHub-Event") ?? "", deliveryId: getH(c.headers, "X-GitHub-Delivery") ?? "" };
  if (p === "gitlab")
    return { event: getH(c.headers, "X-Gitlab-Event") ?? str(j?.object_kind), deliveryId: getH(c.headers, "X-Gitlab-Event-UUID") ?? "" };
  if (p === "stripe") return { event: str(j?.type), deliveryId: str(j?.id) };
  if (p === "slack") {
    const ev = j?.event as Record<string, unknown> | undefined;
    return { event: str(j?.type) === "event_callback" ? str(ev?.type) : str(j?.type), deliveryId: str(j?.event_id) };
  }
  return { event: getH(c.headers, "X-Webhook-Event") ?? str(j?.type) ?? "", deliveryId: getH(c.headers, "X-Webhook-Id") ?? str(j?.id) };
}

// ------------------------------------------------------------------ honest texts

export const NO_HOSTING: Pair = [
  "Learning Mode cannot receive webhooks: a browser tab has no public address and cannot accept inbound HTTP. This tool only works on a request you built here or pasted from your own logs. Nothing was received, hosted or stored on a server.",
  "Learning Mode មិនអាចទទួល webhook បានទេ៖ ផ្ទាំងកម្មវិធីរុករកគ្មានអាសយដ្ឋានសាធារណៈ ហើយមិនអាចទទួល HTTP ចូលបានទេ។ ឧបករណ៍នេះធ្វើការលើសំណើដែលអ្នកបង្កើតនៅទីនេះ ឬបិទភ្ជាប់ពី log របស់អ្នកប៉ុណ្ណោះ។ គ្មានអ្វីត្រូវបានទទួល ឬរក្សាទុកលើម៉ាស៊ីនមេទេ។",
];

export const REAL_RECEIVER: Pair[] = [
  [
    "A public HTTPS URL that the sender can reach (during development use a tunnel such as ngrok or cloudflared to your localhost).",
    "URL HTTPS សាធារណៈដែលអ្នកផ្ញើអាចទៅដល់ (ពេលអភិវឌ្ឍន៍ប្រើ tunnel ដូចជា ngrok ឬ cloudflared ទៅ localhost របស់អ្នក)។",
  ],
  [
    "Access to the raw request body bytes: verify the signature before any JSON parsing or re-serialization.",
    "ចូលដំណើរការ byte ដើមនៃ body សំណើ៖ ផ្ទៀងផ្ទាត់ហត្ថលេខាមុនការ parse JSON ឬ serialize ឡើងវិញ។",
  ],
  [
    "Verify the signature in constant time and reject old timestamps (replay window, typically 5 minutes).",
    "ផ្ទៀងផ្ទាត់ហត្ថលេខាក្នុងពេលថេរ និងបដិសេធ timestamp ចាស់ (ផ្ទាំងបង្ហាញឡើងវិញ ជាធម្មតា 5 នាទី)។",
  ],
  [
    "Answer with a 2xx status quickly (most senders time out after 5 to 30 seconds) and do the real work asynchronously.",
    "ឆ្លើយជាមួយ status 2xx ឱ្យលឿន (អ្នកផ្ញើភាគច្រើន timeout បន្ទាប់ពី 5 ដល់ 30 វិនាទី) ហើយធ្វើការងារពិតប្រាកដដោយអសមកាល។",
  ],
  [
    "Be idempotent: senders retry, so the same event id can arrive more than once and out of order.",
    "ត្រូវ idempotent៖ អ្នកផ្ញើព្យាយាមម្តងទៀត ដូច្នេះ event id ដូចគ្នាអាចមកច្រើនដង និងមិនតាមលំដាប់។",
  ],
];

export const requirementsText = (): string =>
  `${pick(NO_HOSTING)}\n\n${pick(["What a real receiver needs:", "អ្វីដែល receiver ពិតប្រាកដត្រូវការ៖"])}\n${REAL_RECEIVER.map((r) => `- ${pick(r)}`).join("\n")}`;

// ------------------------------------------------------------------ receiver code

export const FRAMEWORKS = ["express", "spring", "fastapi", "go"] as const;
export type Framework = (typeof FRAMEWORKS)[number];
export type Scheme = "hmac" | "token" | "stripe" | "slack";
export const schemeOf = (p: Provider): Scheme => (p === "gitlab" ? "token" : p === "stripe" ? "stripe" : p === "slack" ? "slack" : "hmac");
const sigHeaderOf = (p: Provider, g: GenericScheme): { header: string; prefix: string } =>
  p === "github" ? { header: "X-Hub-Signature-256", prefix: "sha256=" } : { header: g.header, prefix: g.prefix };

export function endpointCode(
  f: Framework,
  p: Provider,
  o: { path: string; envVar: string; tolerance: number; generic?: GenericScheme },
): string {
  const g = o.generic ?? GENERIC_DEFAULT;
  const scheme = schemeOf(p);
  const { header, prefix } = sigHeaderOf(p, g);
  const path = JSON.stringify(o.path);
  const env = o.envVar;
  const tol = o.tolerance;
  if (f === "express") {
    const verify: Record<Scheme, string> = {
      hmac: `  const sig = req.get(${JSON.stringify(header)}) || "";\n  const expected = ${JSON.stringify(prefix)} + crypto.createHmac("sha256", SECRET).update(raw).digest("hex");\n  if (!safeEqual(sig, expected)) return res.status(401).send("invalid signature");`,
      token: `  if (!safeEqual(req.get("X-Gitlab-Token") || "", SECRET)) return res.status(401).send("invalid token");`,
      stripe: `  const parts = Object.fromEntries((req.get("Stripe-Signature") || "").split(",").map((kv) => kv.split("=")));\n  const t = Number(parts.t);\n  if (!t || Math.abs(Date.now() / 1000 - t) > ${tol}) return res.status(400).send("timestamp outside tolerance");\n  const expected = crypto.createHmac("sha256", SECRET).update(t + ".").update(raw).digest("hex");\n  if (!safeEqual(parts.v1 || "", expected)) return res.status(401).send("invalid signature");`,
      slack: `  const ts = req.get("X-Slack-Request-Timestamp") || "";\n  if (!ts || Math.abs(Date.now() / 1000 - Number(ts)) > ${tol}) return res.status(400).send("timestamp outside tolerance");\n  const expected = "v0=" + crypto.createHmac("sha256", SECRET).update("v0:" + ts + ":").update(raw).digest("hex");\n  if (!safeEqual(req.get("X-Slack-Signature") || "", expected)) return res.status(401).send("invalid signature");`,
    };
    return `const express = require("express");\nconst crypto = require("crypto");\n\nconst SECRET = process.env.${env};\nif (!SECRET) throw new Error("${env} is not set");\nconst app = express();\n\nfunction safeEqual(a, b) {\n  const x = Buffer.from(a);\n  const y = Buffer.from(b);\n  return x.length === y.length && crypto.timingSafeEqual(x, y);\n}\n\n// express.raw keeps the exact bytes; express.json() would change them and break the signature\napp.post(${path}, express.raw({ type: "*/*", limit: "1mb" }), (req, res) => {\n  const raw = req.body; // Buffer\n${verify[scheme]}\n  res.status(200).send("ok"); // acknowledge first\n  setImmediate(() => {\n    const event = JSON.parse(raw.toString("utf8"));\n    // TODO: skip event ids you already processed (idempotency), then handle the event\n    console.log("received", event.id || event.type);\n  });\n});\n\napp.listen(3000);\n`;
  }
  if (f === "fastapi") {
    const verify: Record<Scheme, string> = {
      hmac: `    expected = ${JSON.stringify(prefix)} + hmac.new(SECRET, raw, hashlib.sha256).hexdigest()\n    if not hmac.compare_digest(request.headers.get(${JSON.stringify(header)}, ""), expected):\n        raise HTTPException(status_code=401, detail="invalid signature")`,
      token: `    if not hmac.compare_digest(request.headers.get("X-Gitlab-Token", ""), SECRET.decode()):\n        raise HTTPException(status_code=401, detail="invalid token")`,
      stripe: `    parts = dict(kv.split("=", 1) for kv in request.headers.get("Stripe-Signature", "").split(",") if "=" in kv)\n    t = int(parts.get("t", "0"))\n    if not t or abs(time.time() - t) > ${tol}:\n        raise HTTPException(status_code=400, detail="timestamp outside tolerance")\n    expected = hmac.new(SECRET, str(t).encode() + b"." + raw, hashlib.sha256).hexdigest()\n    if not hmac.compare_digest(parts.get("v1", ""), expected):\n        raise HTTPException(status_code=401, detail="invalid signature")`,
      slack: `    ts = request.headers.get("X-Slack-Request-Timestamp", "0")\n    if abs(time.time() - int(ts or 0)) > ${tol}:\n        raise HTTPException(status_code=400, detail="timestamp outside tolerance")\n    expected = "v0=" + hmac.new(SECRET, b"v0:" + ts.encode() + b":" + raw, hashlib.sha256).hexdigest()\n    if not hmac.compare_digest(request.headers.get("X-Slack-Signature", ""), expected):\n        raise HTTPException(status_code=401, detail="invalid signature")`,
    };
    return `import hashlib\nimport hmac\nimport json\nimport os\nimport time\n\nfrom fastapi import BackgroundTasks, FastAPI, HTTPException, Request\n\nSECRET = os.environ[${JSON.stringify(env)}].encode()\napp = FastAPI()\n\n\ndef handle(event: dict) -> None:\n    # TODO: skip event ids you already processed (idempotency), then handle the event\n    print("received", event.get("id") or event.get("type"))\n\n\n@app.post(${path})\nasync def receive(request: Request, background: BackgroundTasks):\n    raw = await request.body()  # exact bytes, never re-serialized JSON\n${verify[scheme]}\n    background.add_task(handle, json.loads(raw))\n    return {"ok": True}  # 200 straight away\n`;
  }
  if (f === "go") {
    const verify: Record<Scheme, string> = {
      hmac: `\tmac := hmac.New(sha256.New, secret)\n\tmac.Write(raw)\n\texpected := ${JSON.stringify(prefix)} + hex.EncodeToString(mac.Sum(nil))\n\tif !hmac.Equal([]byte(r.Header.Get(${JSON.stringify(header)})), []byte(expected)) {\n\t\thttp.Error(w, "invalid signature", http.StatusUnauthorized)\n\t\treturn\n\t}`,
      token: `\tif subtle.ConstantTimeCompare([]byte(r.Header.Get("X-Gitlab-Token")), secret) != 1 {\n\t\thttp.Error(w, "invalid token", http.StatusUnauthorized)\n\t\treturn\n\t}`,
      stripe: `\tvar t, v1 string\n\tfor _, kv := range strings.Split(r.Header.Get("Stripe-Signature"), ",") {\n\t\tif k, v, ok := strings.Cut(strings.TrimSpace(kv), "="); ok {\n\t\t\tif k == "t" {\n\t\t\t\tt = v\n\t\t\t} else if k == "v1" && v1 == "" {\n\t\t\t\tv1 = v\n\t\t\t}\n\t\t}\n\t}\n\tts, err := strconv.ParseInt(t, 10, 64)\n\tif err != nil || math.Abs(float64(time.Now().Unix()-ts)) > ${tol} {\n\t\thttp.Error(w, "timestamp outside tolerance", http.StatusBadRequest)\n\t\treturn\n\t}\n\tmac := hmac.New(sha256.New, secret)\n\tmac.Write([]byte(t + "."))\n\tmac.Write(raw)\n\tif !hmac.Equal([]byte(v1), []byte(hex.EncodeToString(mac.Sum(nil)))) {\n\t\thttp.Error(w, "invalid signature", http.StatusUnauthorized)\n\t\treturn\n\t}`,
      slack: `\tt := r.Header.Get("X-Slack-Request-Timestamp")\n\tts, err := strconv.ParseInt(t, 10, 64)\n\tif err != nil || math.Abs(float64(time.Now().Unix()-ts)) > ${tol} {\n\t\thttp.Error(w, "timestamp outside tolerance", http.StatusBadRequest)\n\t\treturn\n\t}\n\tmac := hmac.New(sha256.New, secret)\n\tmac.Write([]byte("v0:" + t + ":"))\n\tmac.Write(raw)\n\texpected := "v0=" + hex.EncodeToString(mac.Sum(nil))\n\tif !hmac.Equal([]byte(r.Header.Get("X-Slack-Signature")), []byte(expected)) {\n\t\thttp.Error(w, "invalid signature", http.StatusUnauthorized)\n\t\treturn\n\t}`,
    };
    const base = ['"io"', '"log"', '"net/http"', '"os"'];
    const imports = scheme === "token" ? [...base, '"crypto/subtle"'] : [...base, '"crypto/hmac"', '"crypto/sha256"', '"encoding/hex"'];
    if (scheme === "stripe" || scheme === "slack") imports.push('"math"', '"strconv"', '"time"');
    if (scheme === "stripe") imports.push('"strings"');
    return `package main\n\nimport (\n${imports
      .sort()
      .map((i) => `\t${i}`)
      .join(
        "\n",
      )}\n)\n\nfunc main() {\n\tsecret := []byte(os.Getenv(${JSON.stringify(env)}))\n\thttp.HandleFunc(${path}, func(w http.ResponseWriter, r *http.Request) {\n\t\tif r.Method != http.MethodPost {\n\t\t\thttp.Error(w, "method not allowed", http.StatusMethodNotAllowed)\n\t\t\treturn\n\t\t}\n\t\traw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 1<<20)) // exact bytes\n\t\tif err != nil {\n\t\t\thttp.Error(w, "body too large", http.StatusRequestEntityTooLarge)\n\t\t\treturn\n\t\t}\n${verify[scheme].replace(/^\t/gm, "\t\t")}\n\t\tw.WriteHeader(http.StatusOK) // acknowledge first\n\t\tgo func() {\n\t\t\t// TODO: skip event ids you already processed (idempotency), then handle the event\n\t\t\tlog.Printf("received %d bytes", len(raw))\n\t\t}()\n\t})\n\tlog.Fatal(http.ListenAndServe(":8080", nil))\n}\n`;
  }
  // spring
  const verify: Record<Scheme, string> = {
    hmac: `        String expected = ${JSON.stringify(prefix)} + hex(hmac(raw));\n        if (!MessageDigest.isEqual(sig(${JSON.stringify(header)}, headers), expected.getBytes(StandardCharsets.UTF_8))) {\n            return ResponseEntity.status(401).body("invalid signature");\n        }`,
    token: `        if (!MessageDigest.isEqual(sig("X-Gitlab-Token", headers), secret)) {\n            return ResponseEntity.status(401).body("invalid token");\n        }`,
    stripe: `        Map<String, String> parts = new HashMap<>();\n        for (String kv : new String(sig("Stripe-Signature", headers), StandardCharsets.UTF_8).split(",")) {\n            String[] p = kv.trim().split("=", 2);\n            if (p.length == 2) parts.putIfAbsent(p[0], p[1]);\n        }\n        long t = Long.parseLong(parts.getOrDefault("t", "0"));\n        if (t == 0 || Math.abs(System.currentTimeMillis() / 1000 - t) > ${tol}) {\n            return ResponseEntity.status(400).body("timestamp outside tolerance");\n        }\n        byte[] signed = (t + "." + new String(raw, StandardCharsets.UTF_8)).getBytes(StandardCharsets.UTF_8);\n        if (!MessageDigest.isEqual(parts.getOrDefault("v1", "").getBytes(StandardCharsets.UTF_8), hex(hmac(signed)).getBytes(StandardCharsets.UTF_8))) {\n            return ResponseEntity.status(401).body("invalid signature");\n        }`,
    slack: `        String ts = new String(sig("X-Slack-Request-Timestamp", headers), StandardCharsets.UTF_8);\n        if (ts.isEmpty() || Math.abs(System.currentTimeMillis() / 1000 - Long.parseLong(ts)) > ${tol}) {\n            return ResponseEntity.status(400).body("timestamp outside tolerance");\n        }\n        byte[] base = ("v0:" + ts + ":" + new String(raw, StandardCharsets.UTF_8)).getBytes(StandardCharsets.UTF_8);\n        String expected = "v0=" + hex(hmac(base));\n        if (!MessageDigest.isEqual(sig("X-Slack-Signature", headers), expected.getBytes(StandardCharsets.UTF_8))) {\n            return ResponseEntity.status(401).body("invalid signature");\n        }`,
  };
  return `import java.nio.charset.StandardCharsets;\nimport java.security.MessageDigest;\nimport java.util.HashMap;\nimport java.util.Map;\nimport javax.crypto.Mac;\nimport javax.crypto.spec.SecretKeySpec;\nimport org.springframework.http.HttpHeaders;\nimport org.springframework.http.ResponseEntity;\nimport org.springframework.web.bind.annotation.PostMapping;\nimport org.springframework.web.bind.annotation.RequestBody;\nimport org.springframework.web.bind.annotation.RequestHeader;\nimport org.springframework.web.bind.annotation.RestController;\n\n@RestController\npublic class WebhookController {\n\n    private final byte[] secret = System.getenv(${JSON.stringify(env)}).getBytes(StandardCharsets.UTF_8);\n\n    // byte[] keeps the exact body; binding to a DTO would re-serialize it and break the signature\n    @PostMapping(${path})\n    public ResponseEntity<String> receive(@RequestBody byte[] raw, @RequestHeader HttpHeaders headers) throws Exception {\n${verify[scheme]}\n        // acknowledge first, hand the event to an executor or queue (idempotent by event id)\n        return ResponseEntity.ok("ok");\n    }\n\n    private static byte[] sig(String name, HttpHeaders headers) {\n        String v = headers.getFirst(name);\n        return (v == null ? "" : v).getBytes(StandardCharsets.UTF_8);\n    }\n\n    private byte[] hmac(byte[] data) throws Exception {\n        Mac mac = Mac.getInstance("HmacSHA256");\n        mac.init(new SecretKeySpec(secret, "HmacSHA256"));\n        return mac.doFinal(data);\n    }\n\n    private static String hex(byte[] b) {\n        StringBuilder sb = new StringBuilder();\n        for (byte x : b) sb.append(String.format("%02x", x));\n        return sb.toString();\n    }\n}\n`;
}
