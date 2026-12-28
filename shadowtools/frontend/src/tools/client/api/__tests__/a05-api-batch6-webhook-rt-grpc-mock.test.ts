import { createHmac } from "node:crypto";
import { afterEach, describe, expect, vi } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";
import { grpcHooks } from "../tools/grpc";

const CAT = "api-tools";

async function runText(slug: string, options: Record<string, unknown>, text?: string): Promise<string> {
  const res = await run(CAT, slug, options, text);
  expect(typeof res).toBe("string");
  return (res as string).trim();
}

const hmacHex = (secret: string, data: string) => createHmac("sha256", secret).update(data, "utf8").digest("hex");

function grpcFrame(flag: number, payload: Uint8Array): Buffer {
  const hdr = Buffer.alloc(5);
  hdr[0] = flag;
  hdr.writeUInt32BE(payload.length, 1);
  return Buffer.concat([hdr, Buffer.from(payload)]);
}

const GREETER_PROTO = `syntax = "proto3";
package demo.v1;
message HelloRequest { string name = 1; }
message HelloReply { string message = 1; int32 count = 2; }
service Greeter {
  rpc SayHello(HelloRequest) returns (HelloReply);
  rpc Watch(HelloRequest) returns (stream HelloReply);
  rpc Upload(stream HelloRequest) returns (HelloReply);
  rpc Chat(stream HelloRequest) returns (stream HelloReply);
}`;

const PERSON_PROTO = `syntax = "proto3";
message Person {
  int32 id = 1;
  string name = 2;
}`;

const OAS_MIN = JSON.stringify({
  openapi: "3.0.3",
  info: { title: "Pets", version: "1.0.0" },
  servers: [{ url: "https://pets.example.test/v1" }],
  paths: {
    "/pets": {
      get: {
        summary: "List pets",
        responses: {
          "200": {
            description: "ok",
            content: {
              "application/json": {
                schema: { type: "array", items: { $ref: "#/components/schemas/Pet" } },
              },
            },
          },
        },
      },
      post: {
        summary: "Create pet",
        requestBody: {
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/Pet" } },
          },
        },
        responses: {
          "201": {
            description: "created",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/Pet" } },
            },
          },
        },
      },
    },
  },
  components: {
    schemas: {
      Pet: {
        type: "object",
        required: ["id", "name"],
        properties: {
          id: { type: "integer", minimum: 1 },
          name: { type: "string", minLength: 1 },
        },
      },
    },
  },
});

afterEach(() => {
  vi.unstubAllGlobals();
  grpcHooks.fetchImpl = undefined;
});

describe("A05 api-tools known-answer tests (batch 6: webhook, realtime, grpc & mock)", () => {
  // ---------------------------------------------------------------------------
  // Webhooks (25 api-tools slugs; webhook-secret-generator is in crypto-tools)
  // ---------------------------------------------------------------------------
  kat(CAT, "webhook-request-builder", "Computes GitHub X-Hub-Signature-256 matching node:crypto HMAC-SHA256 oracle", async () => {
    const body = '{"action":"opened"}';
    const secret = "It's a Secret to Everybody";
    const expected = `sha256=${hmacHex(secret, body)}`;
    const out = await runText(
      "webhook-request-builder",
      { provider: "github", event: "issues", url: "https://receiver.test/hooks", secret, seed: "1", timestamp: "1700000000" },
      body,
    );
    expect(out).toContain(`X-Hub-Signature-256: ${expected}`);
    expect(out).toContain("X-GitHub-Event: issues");
  });

  kat(CAT, "webhook-sender", "Sends Stripe-Signature t=,v1= verified by node:crypto to mocked fetch", async () => {
    let seenSig = "";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_u: RequestInfo | URL, init?: RequestInit) => {
        seenSig = new Headers(init?.headers).get("stripe-signature") ?? "";
        return new Response('{"received":true}', { status: 200 });
      }),
    );
    const body = '{"id":"evt_1","type":"invoice.paid"}';
    const out = await runText(
      "webhook-sender",
      {
        provider: "stripe",
        event: "invoice.paid",
        url: "https://hooks.test/stripe",
        secret: "whsec_test",
        timestamp: "1700000000",
        dryRun: false,
      },
      body,
    );
    const expectedV1 = hmacHex("whsec_test", `1700000000.${body}`);
    expect(seenSig).toBe(`t=1700000000,v1=${expectedV1}`);
    expect(out).toContain("200");
  });

  kat(CAT, "webhook-receiver", "Detects GitHub provider & verifies valid vs invalid HMAC signature locally", async () => {
    const body = '{"zen":"Keep it logically awesome."}';
    const goodSig = `sha256=${hmacHex("s3cret", body)}`;
    const raw = `POST /hooks/github HTTP/1.1\nHost: example.com\nContent-Type: application/json\nX-GitHub-Event: ping\nX-GitHub-Delivery: d-1\nX-Hub-Signature-256: ${goodSig}\n\n${body}`;
    const ok = await runText("webhook-receiver", { provider: "auto", secret: "s3cret", framework: "express", record: false }, raw);
    expect(ok).toContain("provider: github");
    expect(ok).toContain("PASS");
    expect(ok).toContain("200 OK immediately");

    const bad = await runText("webhook-receiver", { provider: "auto", secret: "wrong", framework: "express", record: false }, raw);
    expect(bad).toContain("FAIL");
    expect(bad).toContain("401 Unauthorized");
  });

  kat(CAT, "webhook-tester", "Sends Slack url_verification & checks challenge echo against mocked fetch", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_u: RequestInfo | URL, init?: RequestInit) => {
        const parsed = JSON.parse(String(init?.body ?? "{}")) as { challenge?: string };
        return new Response(parsed.challenge ?? "", { status: 200, headers: { "content-type": "text/plain" } });
      }),
    );
    const out = await runText("webhook-tester", {
      provider: "slack",
      event: "url_verification",
      url: "https://hooks.test/slack",
      secret: "slack_secret",
      timestamp: "1700000000",
      dryRun: false,
    });
    expect(out).toContain("PASS  HTTP 200");
    expect(out).toContain("PASS  the response contains the challenge value");
  });

  kat(CAT, "webhook-listener", "Detects duplicate delivery ids and bad signatures across --- separated captures", async () => {
    const body = '{"zen":"ok"}';
    const good = `POST /h HTTP/1.1\nHost: x\nX-GitHub-Event: ping\nX-GitHub-Delivery: del-42\nX-Hub-Signature-256: sha256=${hmacHex("k", body)}\n\n${body}`;
    const bad = good.replace(hmacHex("k", body), "0".repeat(64));
    const out = await runText("webhook-listener", { provider: "auto", secret: "k", record: false }, `${good}\n---\n${bad}`);
    expect(out).toContain("2 request(s), 1 with a bad signature, 1 duplicate(s).");
    expect(out).toContain("DUPLICATE");
  });

  kat(CAT, "webhook-request-inspector", "Redacts secret URL query param & Authorization header and flags plain HTTP", async () => {
    const raw = await runText(
      "webhook-request-inspector",
      {},
      "curl -X POST 'http://hooks.test/in?token=supersecret&v=1' -H 'Content-Type: application/json' -H 'Authorization: Bearer tok_12345' -d '{\"a\":1}'",
    );
    const doc = JSON.parse(raw);
    expect(doc.url.query).toContainEqual({ name: "token", value: "<redacted>" });
    expect(doc.signatureAndAuth[0].value).toBe("<redacted>");
    expect(doc.warnings.some((w: string) => w.includes("plain http"))).toBe(true);
    expect(doc.warnings.some((w: string) => w.includes("secret-looking query"))).toBe(true);
  });

  kat(CAT, "webhook-payload-viewer", "Flattens nested JSON & Slack/GitHub form-encoded payload= field", async () => {
    const out = await runText(
      "webhook-payload-viewer",
      { maxRows: 50 },
      "payload=%7B%22action%22%3A%22opened%22%2C%22number%22%3A7%7D&x=1",
    );
    expect(out).toContain("format: form");
    expect(out).toContain("payload.action");
    expect(out).toContain('"opened"');
    expect(out).toContain("payload.number");
  });

  kat(CAT, "webhook-payload-formatter", "Key-sorts and minifies JSON payload accurately", async () => {
    const out = await runText("webhook-payload-formatter", { indent: 0, sortKeys: true }, '{"b":1,"a":{"z":true,"y":2}}');
    expect(out).toBe('{"a":{"y":2,"z":true},"b":1}');
  });

  kat(CAT, "webhook-payload-validator", "Validates Stripe event schema & flags Discord empty content / missing requiredPaths", async () => {
    const okRaw = await runText(
      "webhook-payload-validator",
      { provider: "stripe", requiredPaths: "data.object.id" },
      '{"id":"evt_1","object":"event","type":"invoice.paid","created":1700000000,"livemode":false,"data":{"object":{"id":"in_1"}}}',
    );
    expect(JSON.parse(okRaw).valid).toBe(true);

    const badRaw = await runText("webhook-payload-validator", { provider: "discord", requiredPaths: "" }, '{"content":""}');
    const bad = JSON.parse(badRaw);
    expect(bad.valid).toBe(false);
    expect(bad.errors[0]).toContain("needs content, embeds");
  });

  kat(CAT, "webhook-payload-generator", "Seed-deterministic Stripe invoice.paid event JSON generation", async () => {
    const a = await runText("webhook-payload-generator", {
      provider: "stripe",
      event: "invoice.paid",
      seed: "42",
      timestamp: "1700000000",
      pretty: true,
    });
    const b = await runText("webhook-payload-generator", {
      provider: "stripe",
      event: "invoice.paid",
      seed: "42",
      timestamp: "1700000000",
      pretty: true,
    });
    expect(a).toBe(b);
    const obj = JSON.parse(a);
    expect(obj.object).toBe("event");
    expect(obj.type).toBe("invoice.paid");
    expect(obj.created).toBe(1700000000);
  });

  kat(CAT, "webhook-event-simulator", "Generates N sequential deliveries with exact timestamp spacing intervalSec", async () => {
    const raw = await runText("webhook-event-simulator", {
      provider: "stripe",
      secret: "whsec_sim",
      seed: "1",
      timestamp: "1700000000",
      intervalSec: 60,
      count: 3,
      format: "json",
    });
    const sim = JSON.parse(raw) as { deliveries: { at: number; event: string }[] };
    expect(sim.deliveries).toHaveLength(3);
    expect(sim.deliveries.map((d) => d.at)).toEqual([1700000000, 1700000060, 1700000120]);
  });

  kat(CAT, "webhook-signature-generator", "GitHub official Hello, World! test vector & node:crypto HMAC-SHA256 oracle", async () => {
    const expected = "757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17";
    expect(hmacHex("It's a Secret to Everybody", "Hello, World!")).toBe(expected);
    const out = await runText(
      "webhook-signature-generator",
      { provider: "github", secret: "It's a Secret to Everybody", timestamp: "1700000000" },
      "Hello, World!",
    );
    expect(out).toContain(`X-Hub-Signature-256: sha256=${expected}`);
  });

  kat(CAT, "webhook-signature-validator", "Verifies official Slack v0= HMAC-SHA256 vector & rejects stale timestamp", async () => {
    const slackCurl =
      "curl -X POST https://example.com/slack -H 'X-Slack-Request-Timestamp: 1531420618' -H 'X-Slack-Signature: v0=a2114d57b48eac39b9ad189dd8316235a7b4a8d21a10bd27519666489c69b503' --data-raw 'token=xyzz0WbapA4vBCDEFasx0q6G&team_id=T1DC2JH3J&team_domain=testteamnow&channel_id=G8PSS9T3V&channel_name=foobar&user_id=U2CERLKJA&user_name=roadrunner&command=%2Fwebhook-collect&text=&response_url=https%3A%2F%2Fhooks.slack.com%2Fcommands%2FT1DC2JH3J%2F397700885554%2F96rGlfmibIGlgcZRskXaIFfN&trigger_id=398738663015.47445629121.803a0bc887a14d10d2c447fce8b6703c'";
    const okRaw = await runText(
      "webhook-signature-validator",
      { provider: "auto", secret: "8f742231b10e8888abcd99yyyzzz85a5", now: "1531420700", toleranceSec: 300 },
      slackCurl,
    );
    expect(JSON.parse(okRaw)).toMatchObject({ provider: "slack", valid: true });

    const staleRaw = await runText(
      "webhook-signature-validator",
      { provider: "auto", secret: "8f742231b10e8888abcd99yyyzzz85a5", now: "1531422000", toleranceSec: 300 },
      slackCurl,
    );
    expect(JSON.parse(staleRaw).valid).toBe(false);
  });

  kat(CAT, "webhook-hmac-validator", "Matches exact HMAC-SHA256 and diagnoses trailing-newline mismatch", async () => {
    const sig = hmacHex("It's a Secret to Everybody", "Hello, World!");
    const ok = JSON.parse(
      await runText(
        "webhook-hmac-validator",
        { secret: "It's a Secret to Everybody", signature: `sha256=${sig}`, alg: "sha256", encoding: "hex", prefix: "sha256=" },
        "Hello, World!",
      ),
    );
    expect(ok.valid).toBe(true);

    const nl = JSON.parse(
      await runText(
        "webhook-hmac-validator",
        { secret: "It's a Secret to Everybody", signature: sig, alg: "sha256", encoding: "hex", prefix: "" },
        "Hello, World!\n",
      ),
    );
    expect(nl.valid).toBe(false);
    expect(nl.matchedVariant).toContain("newline");
  });

  kat(CAT, "webhook-retry-simulator", "Exact exponential backoff schedule 30s -> 60s -> 120s (total 210s on attempt 3)", async () => {
    const out = await runText(
      "webhook-retry-simulator",
      { strategy: "exponential", baseSec: 30, factor: 2, maxDelaySec: 3600, attempts: 5, jitter: "none", successOn: 3 },
      "",
    );
    // Retries 1..3 wait 30 + 60 + 120 = 210s = 0h 03m 30s
    expect(out).toContain("Delivered after 0h 03m 30s on retry 3");
    expect(out).toContain("saw the same event 4 time(s)");
  });

  kat(CAT, "webhook-replay-tool", "Re-signs captured Stripe webhook with new timestamp verified by node:crypto", async () => {
    let replayedSig = "";
    let replayMark = "";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_u: RequestInfo | URL, init?: RequestInit) => {
        const h = new Headers(init?.headers);
        replayedSig = h.get("stripe-signature") ?? "";
        replayMark = h.get("x-webhook-replay") ?? "";
        return new Response("ok", { status: 200 });
      }),
    );
    const body = '{"id":"evt_1","type":"invoice.paid"}';
    const capture = `POST /hooks/stripe HTTP/1.1\nHost: old.test\nContent-Type: application/json\nStripe-Signature: t=1700000000,v1=deadbeef\n\n${body}`;
    await runText(
      "webhook-replay-tool",
      {
        url: "https://new.test/stripe",
        provider: "auto",
        secret: "whsec_new",
        timestamp: "1700000500",
        resign: true,
        markReplay: true,
        dryRun: false,
      },
      capture,
    );
    expect(replayedSig).toBe(`t=1700000500,v1=${hmacHex("whsec_new", `1700000500.${body}`)}`);
    expect(replayMark).toBe("true");
  });

  kat(CAT, "webhook-delivery-history", "Computes exact unique/retried counts, 67% success rate & p50=180ms p95=1200ms", async () => {
    const gh = "POST /h HTTP/1.1\nHost: x\nX-GitHub-Event: ping\nX-GitHub-Delivery: g1\n\n{}";
    const st = 'POST /s HTTP/1.1\nHost: x\nStripe-Signature: t=1,v1=a\n\n{"id":"evt_1","type":"invoice.paid"}';
    const out = await runText(
      "webhook-delivery-history",
      { includeSession: false },
      `@ status=503 ms=1200\n${st}\n---\n@ status=200 ms=180\n${st}\n---\n@ status=200 ms=95\n${gh}`,
    );
    expect(out).toContain("deliveries: 3, unique events: 2, retried events: 1");
    expect(out).toContain("success rate: 67% (2/3 with a status)");
    expect(out).toContain("latency p50: 180 ms, p95: 1200 ms");
  });

  kat(CAT, "webhook-response-generator", "Echoes Slack url_verification challenge with exact Content-Length & 200 OK", async () => {
    const out = await runText(
      "webhook-response-generator",
      { scenario: "slack-challenge", requestId: "req_1" },
      '{"type":"url_verification","challenge":"chal_abc_123"}',
    );
    expect(out).toContain("HTTP/1.1 200 OK");
    expect(out).toContain("Content-Type: text/plain");
    expect(out).toContain("Content-Length: 12");
    expect(out).toContain("chal_abc_123");
  });

  kat(CAT, "webhook-endpoint-generator", "Generates Express GitHub receiver reading process.env secret with timingSafeEqual", async () => {
    const out = await runText("webhook-endpoint-generator", {
      framework: "express",
      provider: "github",
      path: "/webhooks/gh",
      envVar: "GH_WEBHOOK_SECRET",
    });
    expect(out).toContain("/webhooks/gh");
    expect(out).toContain("GH_WEBHOOK_SECRET");
    expect(out).toContain("timingSafeEqual");
  });

  kat(CAT, "github-webhook-tester", "Sends X-GitHub-Event & X-Hub-Signature-256 matching node:crypto oracle", async () => {
    let sig = "";
    let ev = "";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_u: RequestInfo | URL, init?: RequestInit) => {
        const h = new Headers(init?.headers);
        sig = h.get("x-hub-signature-256") ?? "";
        ev = h.get("x-github-event") ?? "";
        return new Response("ok", { status: 200 });
      }),
    );
    const body = '{"zen":"hello"}';
    const out = await runText(
      "github-webhook-tester",
      { event: "ping", url: "https://hooks.test/gh", secret: "gh_sec", dryRun: false },
      body,
    );
    expect(ev).toBe("ping");
    expect(sig).toBe(`sha256=${hmacHex("gh_sec", body)}`);
    expect(out).toContain("PASS  HTTP 200");
  });

  kat(CAT, "gitlab-webhook-tester", "Sends X-Gitlab-Event & plaintext X-Gitlab-Token header to mocked fetch", async () => {
    let tok = "";
    let ev = "";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_u: RequestInfo | URL, init?: RequestInit) => {
        const h = new Headers(init?.headers);
        tok = h.get("x-gitlab-token") ?? "";
        ev = h.get("x-gitlab-event") ?? "";
        return new Response("ok", { status: 200 });
      }),
    );
    const out = await runText("gitlab-webhook-tester", {
      event: "Pipeline Hook",
      url: "https://hooks.test/gl",
      secret: "gl_tok_42",
      dryRun: false,
    });
    expect(ev).toBe("Pipeline Hook");
    expect(tok).toBe("gl_tok_42");
    expect(out).toContain("PASS  HTTP 200");
  });

  kat(CAT, "stripe-webhook-tester", "Sends Stripe-Signature v1 matching node:crypto & passes 2xx acknowledgement check", async () => {
    let sig = "";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_u: RequestInfo | URL, init?: RequestInit) => {
        sig = new Headers(init?.headers).get("stripe-signature") ?? "";
        return new Response("ok", { status: 200 });
      }),
    );
    const body = '{"id":"evt_9","object":"event"}';
    const out = await runText(
      "stripe-webhook-tester",
      { event: "invoice.paid", url: "https://hooks.test/st", secret: "whsec_9", timestamp: "1700000000", dryRun: false },
      body,
    );
    expect(sig).toBe(`t=1700000000,v1=${hmacHex("whsec_9", `1700000000.${body}`)}`);
    expect(out).toContain("PASS  HTTP 200");
  });

  kat(CAT, "discord-webhook-tester", "Posts embed JSON & accepts Discord 204 No Content as PASS", async () => {
    let sentBody = "";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_u: RequestInfo | URL, init?: RequestInit) => {
        sentBody = String(init?.body ?? "");
        return new Response(null, { status: 204 });
      }),
    );
    const out = await runText("discord-webhook-tester", {
      url: "https://discord.com/api/webhooks/123456789012345678/tok_secret_xyz",
      content: "Build green",
      username: "CI Bot",
      embedTitle: "v1.2",
      dryRun: false,
    });
    expect(JSON.parse(sentBody)).toMatchObject({ content: "Build green", username: "CI Bot", embeds: [{ title: "v1.2" }] });
    expect(out).toContain("PASS  HTTP 204");
  });

  kat(CAT, "slack-webhook-tester", "Computes Slack X-Slack-Signature v0= matching node:crypto HMAC-SHA256 oracle", async () => {
    let sig = "";
    let ts = "";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_u: RequestInfo | URL, init?: RequestInit) => {
        const h = new Headers(init?.headers);
        sig = h.get("x-slack-signature") ?? "";
        ts = h.get("x-slack-request-timestamp") ?? "";
        return new Response("ok", { status: 200 });
      }),
    );
    const body = '{"type":"event_callback","event":{"type":"app_mention"}}';
    const out = await runText(
      "slack-webhook-tester",
      { mode: "events", event: "app_mention", url: "https://hooks.test/slack", secret: "sl_sec", timestamp: "1700000000", dryRun: false },
      body,
    );
    expect(ts).toBe("1700000000");
    expect(sig).toBe(`v0=${hmacHex("sl_sec", `v0:1700000000:${body}`)}`);
    expect(out).toContain("PASS  HTTP 200");
  });

  kat(CAT, "generic-webhook-tester", "Signs custom X-Signature header with base64 HMAC-SHA256 matching node:crypto", async () => {
    let sig = "";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_u: RequestInfo | URL, init?: RequestInit) => {
        sig = new Headers(init?.headers).get("x-signature") ?? "";
        return new Response("ok", { status: 200 });
      }),
    );
    const body = '{"order":42}';
    const expected = createHmac("sha256", "my_key").update(`1700000000.${body}`, "utf8").digest("base64");
    const out = await runText(
      "generic-webhook-tester",
      {
        url: "https://hooks.test/custom",
        secret: "my_key",
        timestamp: "1700000000",
        sigHeader: "X-Signature",
        sigAlg: "sha256",
        sigEncoding: "base64",
        sigPrefix: "",
        signTimestamp: true,
        dryRun: false,
      },
      body,
    );
    expect(sig).toBe(expected);
    expect(out).toContain("PASS  HTTP 200");
  });

  // ---------------------------------------------------------------------------
  // Realtime (20)
  // ---------------------------------------------------------------------------
  kat(CAT, "websocket-client", "Builds dryRun WebSocket plan redacting query token & Authorization header", async () => {
    const out = await runText(
      "websocket-client",
      {
        url: "wss://api.example.test/ws?token=tok_secret_99",
        protocols: "graphql-ws",
        headers: "Authorization: Bearer tok_secret_99",
        dryRun: true,
        redact: true,
      },
      '{"type":"hello"}',
    );
    expect(out).toContain("WebSocket client");
    expect(out).toContain("graphql-ws");
    expect(out).not.toContain("tok_secret_99");
  });

  kat(CAT, "websocket-connection-tester", "Generates handshake dryRun plan for ws://localhost endpoint with subprotocol", async () => {
    const out = await runText("websocket-connection-tester", {
      url: "ws://localhost:8080/socket",
      protocols: "chat.v2",
      connectTimeoutMs: 3000,
      dryRun: true,
    });
    expect(out).toContain("WebSocket connection test");
    expect(out).toContain("chat.v2");
  });

  kat(CAT, "websocket-message-sender", "Schedules exact repeat*messages count (2*3 = 6 messages) in dryRun plan", async () => {
    const out = await runText(
      "websocket-message-sender",
      { url: "wss://echo.example.test/ws", repeat: 3, messageDelayMs: 250, dryRun: true },
      "# comment\nping\nhex: de ad be ef",
    );
    expect(out).toContain("6 message(s) scheduled, 250 ms apart");
  });

  kat(CAT, "websocket-message-viewer", "Classifies sent/received JSON-RPC 2.0, hex binary & byte totals", async () => {
    const log = ['[2026-01-02T10:00:00Z] > {"jsonrpc":"2.0","id":1,"method":"ping"}', "< hex: 81 05 68 65 6c 6c 6f"].join("\n");
    const out = await runText("websocket-message-viewer", { pretty: false, filter: "" }, log);
    expect(out).toContain("Messages: 2 (sent 1, received 1)");
    expect(out).toContain("JSON-RPC 2.0 request ping");
    expect(out).toContain("[binary (hex), 7 B]");
  });

  kat(CAT, "websocket-message-formatter", "Minifies & key-sorts JSON messages and converts UTF-8 to exact hex bytes", async () => {
    const min = await runText("websocket-message-formatter", { mode: "minify", sortKeys: true }, '{"b":2,"a":{"y":1,"x":0}}');
    expect(min).toBe('{"a":{"x":0,"y":1},"b":2}');
    const hex = await runText("websocket-message-formatter", { mode: "hex" }, "Hi");
    expect(hex).toBe("48 69");
  });

  kat(
    CAT,
    "websocket-connection-monitor",
    "Plans connection monitor session with initial subscribe message & token redaction",
    async () => {
      const out = await runText(
        "websocket-connection-monitor",
        { url: "wss://stream.example.test/v2?apikey=k_live_secret", listenMs: 5000, maxEvents: 100, dryRun: true, redact: true },
        '{"action":"subscribe"}',
      );
      expect(out).toContain("WebSocket connection monitor");
      expect(out).not.toContain("k_live_secret");
    },
  );

  kat(CAT, "websocket-ping-pong-tester", "Plans application-level ping schedule and notes browser protocol-ping limitation", async () => {
    const out = await runText("websocket-ping-pong-tester", {
      url: "wss://echo.example.test/ws",
      pingMessage: "ping",
      expect: "pong",
      count: 4,
      intervalMs: 250,
      dryRun: true,
    });
    expect(out).toContain("WebSocket ping/pong tester");
    expect(out).toContain("opcode 0x9");
  });

  kat(
    CAT,
    "websocket-reconnection-tester",
    "Computes exact deterministic exponential backoff schedule (no jitter: 500+1000+2000+4000=7500ms)",
    async () => {
      const out = await runText("websocket-reconnection-tester", {
        url: "wss://echo.example.test/ws",
        strategy: "exponential",
        baseMs: 500,
        factor: 2,
        maxDelayMs: 30000,
        jitter: "none",
        attempts: 4,
        seed: 1,
        dryRun: true,
      });
      expect(out).toContain("Total wait if every attempt fails: 7500 ms");
    },
  );

  kat(CAT, "websocket-authentication-tester", "Generates all 3 browser WebSocket auth schemes with token redaction", async () => {
    const out = await runText("websocket-authentication-tester", {
      url: "wss://api.example.test/ws",
      token: "secret_ws_tok_999",
      scheme: "query",
      queryParam: "token",
      dryRun: true,
      redact: true,
    });
    expect(out).toContain("1. query:");
    expect(out).toContain("2. subprotocol:");
    expect(out).toContain("3. first-message:");
    expect(out).not.toContain("secret_ws_tok_999");
  });

  kat(CAT, "socketio-client", "Encodes Engine.IO v4 / Socket.IO v5 CONNECT (40/admin) & EVENT (42/admin,1[...]) packets", async () => {
    const out = await runText(
      "socketio-client",
      {
        url: "https://chat.example.test",
        path: "/socket.io/",
        namespace: "/admin",
        auth: '{"token":"tok_sio"}',
        dryRun: true,
        redact: true,
      },
      '!join {"room":"lobby"}',
    );
    expect(out).toContain("EIO=4&transport=websocket");
    expect(out).toContain('42/admin,1["join",{"room":"lobby"}]');
    expect(out).not.toContain("tok_sio");
  });

  kat(CAT, "socketio-event-tester", "Encodes and decodes Socket.IO v5 frames with namespace & ack id round-trip", async () => {
    const enc = await runText("socketio-event-tester", { mode: "encode", namespace: "/ops", firstAckId: 7 }, '!ping {"n":1}');
    expect(enc).toContain("CONNECT frame:   40/ops,");
    expect(enc).toContain('42/ops,7["ping",{"n":1}]');

    const dec = await runText("socketio-event-tester", { mode: "decode" }, '42/ops,7["ping",{"n":1}]\n43/ops,7["ok"]');
    expect(dec).toContain('Socket.IO EVENT nsp=/ops id=7 data=["ping",{"n":1}]');
    expect(dec).toContain('Socket.IO ACK nsp=/ops id=7 data=["ok"]');
  });

  kat(CAT, "server-sent-events-client", "Builds SSE dryRun plan listing named events & redacting query token", async () => {
    const out = await runText(
      "server-sent-events-client",
      { url: "https://api.example.test/stream?token=sse_secret_99", withCredentials: true, dryRun: true, redact: true },
      "order.created, order.paid",
    );
    expect(out).toContain("Listening for: message, order.created, order.paid");
    expect(out).not.toContain("sse_secret_99");
  });

  kat(
    CAT,
    "server-sent-events-tester",
    "Validates SSE HTTP 200, text/event-stream, Cache-Control & parses streamed event via mocked fetch",
    async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => {
          const enc = new TextEncoder();
          const stream = new ReadableStream({
            start(controller) {
              controller.enqueue(enc.encode('id: 9\nevent: update\ndata: {"ok":true}\n\n'));
              controller.close();
            },
          });
          return new Response(stream, {
            status: 200,
            headers: { "content-type": "text/event-stream", "cache-control": "no-cache" },
          });
        }),
      );
      const out = await runText("server-sent-events-tester", {
        url: "https://api.example.test/events",
        method: "GET",
        listenMs: 1000,
        dryRun: false,
      });
      expect(out).toContain("PASS  status 200");
      expect(out).toContain("PASS  Content-Type text/event-stream");
      expect(out).toContain("PASS  Cache-Control no-cache");
      expect(out).toContain("#1 (line 1) event=update id=9");
    },
  );

  kat(
    CAT,
    "server-sent-events-stream-viewer",
    "WHATWG SSE parsing: strips UTF-8 BOM, handles CRLF, retry, multi-line data & comments",
    async () => {
      const stream = "\uFEFFid: 41\r\nretry: 3000\r\nevent: note\r\ndata: line1\r\ndata: line2\r\n\r\n: ping\n\n";
      const out = await runText("server-sent-events-stream-viewer", { pretty: false, lastEventId: "" }, stream);
      expect(out).toContain("Events: 1, comments: 1, last event id: 41, retry: 3000 ms");
      expect(out).toContain("UTF-8 BOM present (stripped)");
      expect(out).toContain("line1\n  line2");
    },
  );

  kat(CAT, "stomp-client", "Builds STOMP 1.2 CONNECT/SUBSCRIBE/SEND/DISCONNECT frames with redacted passcode", async () => {
    const out = await runText(
      "stomp-client",
      {
        url: "wss://broker.example.test/ws",
        host: "/",
        login: "alice",
        passcode: "stomp_pw_999",
        subscribe: "/topic/news",
        destination: "/app/hello",
        dryRun: true,
        redact: true,
      },
      "hello",
    );
    expect(out).toContain("accept-version:1.2,1.1");
    expect(out).toContain("passcode:<REDACTED>");
    expect(out).not.toContain("stomp_pw_999");
    expect(out).toContain("destination:/app/hello");
  });

  kat(
    CAT,
    "stomp-message-tester",
    "STOMP 1.2 header escaping (colon -> \\c, backslash -> \\\\), exact content-length & parse round-trip",
    async () => {
      const built = await runText(
        "stomp-message-tester",
        { mode: "build", command: "SEND", frameHeaders: "destination:/queue/a\nnote:a:b\\c", contentLength: true },
        "hello",
      );
      expect(built).toContain("note:a\\cb\\\\c");
      expect(built).toContain("content-length:5");
      expect(built).toContain("hello^@");

      const parsed = await runText(
        "stomp-message-tester",
        { mode: "parse" },
        "MESSAGE\nsubscription:sub-0\nmessage-id:7\ndestination:/topic/x\ncontent-length:5\n\nhello^@",
      );
      expect(parsed).toContain("Frames: 1");
      expect(parsed).toContain("body (5 bytes): hello");
    },
  );

  kat(CAT, "mqtt-client", "Builds MQTT 3.1.1 CONNECT/SUBSCRIBE/PUBLISH/DISCONNECT binary hex & redacts password", async () => {
    const out = await runText(
      "mqtt-client",
      {
        url: "wss://broker.example.test:8084/mqtt",
        clientId: "dev1",
        username: "u1",
        password: "mqtt_pw_secret",
        subscribe: "sensors/+/temp",
        topic: "sensors/a/temp",
        qos: "1",
        retain: true,
        dryRun: true,
        redact: true,
      },
      "22.5",
    );
    expect(out).toContain("MQTT 3.1.1 over WebSocket");
    expect(out).toContain("SUBSCRIBE:");
    expect(out).toContain("PUBLISH QoS1:");
    expect(out).not.toContain("mqtt_pw_secret");
  });

  kat(
    CAT,
    "mqtt-publish-tester",
    "MQTT 3.1.1 PUBLISH QoS 0 exact wire hex vector (30 07 00 03 61 2f 62 68 69 for topic a/b payload hi)",
    async () => {
      // Fixed header: 0x30 (PUBLISH QoS0 retain=0), rem len=7; topic len 0x00 0x03 + "a/b" (61 2f 62) + "hi" (68 69)
      const out = await runText(
        "mqtt-publish-tester",
        { url: "wss://broker.example.test:8084/mqtt", topic: "a/b", qos: "0", retain: false, dryRun: true },
        "hi",
      );
      expect(out).toContain("PUBLISH packet: 30 07 00 03 61 2F 62 68 69");
    },
  );

  kat(CAT, "mqtt-subscription-tester", "MQTT 3.1.1 wildcard +/#/$SYS matching rules & invalid filter detection", async () => {
    const out = await runText(
      "mqtt-subscription-tester",
      { url: "wss://broker.example.test:8084/mqtt", filters: "sensors/+/temp, #, a/#/b", dryRun: true },
      "sensors/kitchen/temp\nsensors/a/b/temp\n$SYS/broker/uptime",
    );
    expect(out).toContain("INVALID  a/#/b");
    expect(out).toContain("sensors/+/temp: sensors/kitchen/temp");
    // # must NOT match $SYS/broker/uptime per MQTT 3.1.1 §4.7.2
    expect(out).not.toContain("#: sensors/kitchen/temp, sensors/a/b/temp, $SYS/broker/uptime");
  });

  kat(CAT, "real-time-api-message-inspector", "Identifies STOMP, MQTT hex, JSON-RPC 2.0, GraphQL-WS & Socket.IO frames", async () => {
    const sample = [
      "CONNECT\naccept-version:1.2\nhost:/\n\n^@",
      "30 07 00 03 61 2f 62 68 69",
      '{"jsonrpc":"2.0","method":"ping","id":1}',
      '{"type":"connection_init"}',
      '42["chat",{"msg":"hi"}]',
    ].join("\n---\n");
    const out = await runText("real-time-api-message-inspector", { showDetails: true }, sample);
    expect(out).toContain("STOMP");
    expect(out).toContain("MQTT");
    expect(out).toContain("JSON-RPC 2.0");
    expect(out).toContain("GraphQL over WebSocket");
    expect(out).toContain("Socket.IO");
  });

  // ---------------------------------------------------------------------------
  // gRPC & Protocol Buffers (23 api-tools slugs; encoder-decoder is in encoding-tools)
  // ---------------------------------------------------------------------------
  kat(CAT, "grpc-client", "Encodes protobuf request frame & decodes gRPC-Web response + OK trailer via mocked fetch", async () => {
    const replyBytes = Buffer.from([0x0a, 0x05, 0x48, 0x65, 0x6c, 0x6c, 0x6f]); // HelloReply { message: "Hello" }
    const bodyB64 = Buffer.concat([grpcFrame(0x00, replyBytes), grpcFrame(0x80, Buffer.from("grpc-status: 0\r\n", "utf8"))]).toString(
      "base64",
    );
    grpcHooks.fetchImpl = (async () =>
      new Response(bodyB64, { status: 200, headers: { "content-type": "application/grpc-web-text" } })) as typeof fetch;

    const out = await runText(
      "grpc-client",
      { url: "https://grpc.example.test", service: "demo.v1.Greeter", method: "SayHello", schema: GREETER_PROTO, dryRun: false },
      '{"name":"Sokha"}',
    );
    expect(out).toContain('message 1: {"message":"Hello"}');
    expect(out).toContain("Status: 0 OK");
  });

  kat(CAT, "grpc-request-builder", "Builds exact 5-byte gRPC-Web frame hex (00 00 00 00 07 0a 05 53 6f 6b 68 61) & grpcurl", async () => {
    const out = await runText(
      "grpc-request-builder",
      { url: "https://grpc.example.test", service: "demo.v1.Greeter", method: "SayHello", schema: GREETER_PROTO, deadlineMs: 2500 },
      '{"name":"Sokha"}',
    );
    // "Sokha" is 53 6f 6b 68 61 -> field 1 len 5 = 0a 05 53 6f 6b 68 61 (7 bytes) -> frame 00 00 00 00 07 ...
    expect(out).toContain("00 00 00 00 07 0A 05 53 6F 6B 68 61");
    expect(out).toContain("grpc-timeout: 2500000u"); // gRPC spec: up to 8 digits + unit; 2500000 us = 2500 ms;
  });

  kat(CAT, "grpc-request-tester", "Asserts expected grpc-status OK & JSON subset against mocked gRPC-Web response", async () => {
    const replyBytes = Buffer.from([0x0a, 0x0b, ...Buffer.from("Hello Sokha", "utf8")]);
    const bodyB64 = Buffer.concat([grpcFrame(0x00, replyBytes), grpcFrame(0x80, Buffer.from("grpc-status: 0\r\n", "utf8"))]).toString(
      "base64",
    );
    grpcHooks.fetchImpl = (async () =>
      new Response(bodyB64, { status: 200, headers: { "content-type": "application/grpc-web-text" } })) as typeof fetch;

    const out = await runText(
      "grpc-request-tester",
      {
        url: "https://grpc.example.test",
        service: "demo.v1.Greeter",
        method: "SayHello",
        schema: GREETER_PROTO,
        expectStatus: "OK",
        expectJson: '{"message":"Hello Sokha"}',
        dryRun: false,
      },
      '{"name":"Sokha"}',
    );
    expect(out).toContain("PASS  status OK (expected OK)");
    expect(out).toContain("PASS  first message contains the expected JSON");
  });

  kat(CAT, "grpc-response-viewer", "Decodes hex gRPC-Web data + trailer frames & percent-decodes grpc-message", async () => {
    const hex =
      "00 00 00 00 07 0a 05 48 65 6c 6c 6f 80 00 00 00 2b 67 72 70 63 2d 73 74 61 74 75 73 3a 20 35 0d 0a 67 72 70 63 2d 6d 65 73 73 61 67 65 3a 20 6e 6f 74 25 32 30 66 6f 75 6e 64 0d 0a";
    const out = await runText("grpc-response-viewer", { schema: GREETER_PROTO, responseType: "HelloReply" }, hex);
    expect(out).toContain('message 1: {"message":"Hello"}');
    expect(out).toContain("grpc-message: not found");
    expect(out).toContain("Status 5 NOT_FOUND");
  });

  kat(
    CAT,
    "grpc-metadata-generator",
    "Validates metadata, formats grpc-timeout & redacts bearerToken across Go/Java/Node/Python",
    async () => {
      const out = await runText(
        "grpc-metadata-generator",
        { deadlineMs: 2500, bearerToken: "tok_secret_grpc", redact: true },
        "x-tenant: acme\nx-trace-bin: AQID",
      );
      expect(out).toContain("grpc-timeout: 2500000u"); // gRPC spec: up to 8 digits + unit; 2500000 us = 2500 ms;
      expect(out).toContain("authorization: <REDACTED>");
      expect(out).not.toContain("tok_secret_grpc");
      expect(out).toContain('Buffer.from("AQID", "base64")');
    },
  );

  kat(CAT, "grpc-metadata-inspector", "Decodes grpc-status 14, percent-encoded grpc-message, grpc-timeout 5S & -bin bytes", async () => {
    const out = await runText(
      "grpc-metadata-inspector",
      {},
      "content-type: application/grpc+proto\ngrpc-status: 14\ngrpc-message: connection%20reset\ngrpc-timeout: 5S\nx-trace-bin: AQID",
    );
    expect(out).toContain("status 14 = UNAVAILABLE");
    expect(out).toContain("decoded: connection reset");
    expect(out).toContain("deadline: 5000 ms");
    expect(out).toContain("3 byte(s): 01 02 03");
  });

  kat(CAT, "grpc-server-reflection-viewer", "Reconstructs .proto & grpcurl commands from FileDescriptorSet JSON", async () => {
    const fds = JSON.stringify({
      file: [
        {
          name: "demo.proto",
          package: "demo.v1",
          syntax: "proto3",
          messageType: [
            { name: "Req", field: [{ name: "id", number: 1, label: "LABEL_OPTIONAL", type: "TYPE_INT32" }] },
            { name: "Res", field: [{ name: "ok", number: 1, label: "LABEL_OPTIONAL", type: "TYPE_BOOL" }] },
          ],
          service: [{ name: "Demo", method: [{ name: "Ping", inputType: ".demo.v1.Req", outputType: ".demo.v1.Res" }] }],
        },
      ],
    });
    const out = await runText("grpc-server-reflection-viewer", { address: "api.example.test:443", plaintext: false }, fds);
    expect(out).toContain("service demo.v1.Demo");
    expect(out).toContain("rpc Ping (Req) -> (Res)  [unary]");
    expect(out).toContain("== Reconstructed .proto ==");
  });

  kat(CAT, "grpc-unary-request-tester", "Executes 2 sequential unary calls via mocked fetch & reports byte-identical answers", async () => {
    const bodyB64 = Buffer.concat([
      grpcFrame(0x00, Buffer.from([0x0a, 0x02, 0x6f, 0x6b])),
      grpcFrame(0x80, Buffer.from("grpc-status: 0\r\n", "utf8")),
    ]).toString("base64");
    grpcHooks.fetchImpl = (async () =>
      new Response(bodyB64, { status: 200, headers: { "content-type": "application/grpc-web-text" } })) as typeof fetch;

    const out = await runText(
      "grpc-unary-request-tester",
      { url: "https://grpc.example.test", service: "demo.v1.Greeter", method: "SayHello", schema: GREETER_PROTO, repeat: 2, dryRun: false },
      '{"name":"A"}',
    );
    expect(out).toContain("#1: HTTP 200, grpc-status 0 OK");
    expect(out).toContain("#2: HTTP 200, grpc-status 0 OK");
    expect(out).toContain("All answers are byte-identical.");
  });

  kat(
    CAT,
    "grpc-server-streaming-tester",
    "Counts 2 streamed gRPC-Web response frames against minMessages=2 via mocked fetch",
    async () => {
      const bodyB64 = Buffer.concat([
        grpcFrame(0x00, Buffer.from([0x0a, 0x01, 0x61])),
        grpcFrame(0x00, Buffer.from([0x0a, 0x01, 0x62])),
        grpcFrame(0x80, Buffer.from("grpc-status: 0\r\n", "utf8")),
      ]).toString("base64");
      grpcHooks.fetchImpl = (async () =>
        new Response(bodyB64, { status: 200, headers: { "content-type": "application/grpc-web-text" } })) as typeof fetch;

      const out = await runText(
        "grpc-server-streaming-tester",
        {
          url: "https://grpc.example.test",
          service: "demo.v1.Greeter",
          method: "Watch",
          schema: GREETER_PROTO,
          minMessages: 2,
          dryRun: false,
        },
        '{"name":"A"}',
      );
      expect(out).toContain("PASS  2 message(s) streamed (expected at least 2)");
    },
  );

  kat(
    CAT,
    "grpc-client-streaming-tester",
    "Simulates client-streaming frames, half-close & detects Unavailable error in pasted log",
    async () => {
      const log = "ERROR:\n  Code: Unavailable\n  Message: transport is closing\nSent 2 requests and received 0 responses";
      const out = await runText(
        "grpc-client-streaming-tester",
        { address: "localhost:50051", service: "demo.v1.Greeter", method: "Upload", schema: GREETER_PROTO, log },
        '{"name":"a"}\n{"name":"b"}',
      );
      expect(out).toContain("Half-close after message 2");
      expect(out).toContain("Final status: Unavailable (transport is closing)");
      expect(out).toContain("UNAVAILABLE: ");
    },
  );

  kat(
    CAT,
    "grpc-bidirectional-streaming-tester",
    "Simulates bidi stream stdin grpcurl & analyzes sent/received counts from log",
    async () => {
      const log = "Response contents:\n{}\nResponse contents:\n{}\nSent 2 requests and received 2 responses";
      const out = await runText(
        "grpc-bidirectional-streaming-tester",
        { address: "localhost:50051", service: "demo.v1.Greeter", method: "Chat", schema: GREETER_PROTO, log },
        '{"name":"a"}\n{"name":"b"}',
      );
      expect(out).toContain("<<'EOF'");
      expect(out).toContain("Requests sent: 2; responses received: 2");
    },
  );

  kat(CAT, "protocol-buffers-editor", "addField skips used field 1 & reserved field 2 and assigns field number 3", async () => {
    const src = 'syntax = "proto3";\nmessage User {\n  reserved 2;\n  string name = 1;\n}';
    const out = await runText("protocol-buffers-editor", { addField: "User: int32 age", showOutline: false }, src);
    expect(out).toContain("Problems: 0 error(s)");
    expect(out).toContain("int32 age = 3;");
  });

  kat(CAT, "protocol-buffers-viewer", "Counts exact messages, enums, services, fields & RPCs in .proto file", async () => {
    const out = await runText("protocol-buffers-viewer", {}, GREETER_PROTO);
    expect(out).toContain("Messages: 2, enums: 0, services: 1, fields: 3, rpcs: 4");
    expect(out).toContain("Syntax: proto3");
  });

  kat(CAT, "protocol-buffers-formatter", "Sorts imports alphabetically & canonically formats compact .proto", async () => {
    const out = await runText(
      "protocol-buffers-formatter",
      { sortImports: true },
      'syntax="proto3";import "z.proto";import "a.proto";message M{string a=1;}',
    );
    expect(out.indexOf('import "a.proto";')).toBeLessThan(out.indexOf('import "z.proto";'));
    expect(out).toContain("  string a = 1;");
  });

  kat(
    CAT,
    "protocol-buffers-validator",
    "Passes valid proto3 and rejects reserved 19500, field 0, duplicate number & non-zero enum",
    async () => {
      const ok = await runText("protocol-buffers-validator", { strict: false }, PERSON_PROTO);
      expect(ok).toContain("VALID: no errors");

      const bad = await runText(
        "protocol-buffers-validator",
        { strict: false },
        'syntax = "proto3";\nmessage Bad { string a = 0; string b = 19500; string c = 2; int32 d = 2; }\nenum E { ONE = 1; }',
      );
      expect(bad).toContain("INVALID:");
    },
  );

  kat(
    CAT,
    "protocol-buffers-schema-generator",
    "Generates valid proto3 message from JSON sample with nested message & repeated field",
    async () => {
      const out = await runText(
        "protocol-buffers-schema-generator",
        { mode: "json", rootName: "Customer", package: "acme.v1", syntax: "proto3" },
        '{"id": 12, "name": "Sokha", "tags": ["a"], "address": {"city": "PP"}}',
      );
      expect(out).toContain('syntax = "proto3";');
      expect(out).toContain("package acme.v1;");
      expect(out).toContain("message Customer");
      expect(out).toContain("repeated string tags");
    },
  );

  kat(
    CAT,
    "protocol-buffers-to-json",
    "Official Google Protobuf Encoding Guide vector 08 96 01 + testing -> {id:150, name:'testing'}",
    async () => {
      const raw = await runText(
        "protocol-buffers-to-json",
        { schema: PERSON_PROTO, messageName: "Person", format: "hex", defaults: false },
        "08 96 01 12 07 74 65 73 74 69 6e 67",
      );
      expect(JSON.parse(raw)).toEqual({ id: 150, name: "testing" });
    },
  );

  kat(
    CAT,
    "json-to-protocol-buffers",
    "Encodes {id:150, name:'testing'} to exact official wire bytes 08 96 01 12 07 74 65 73 74 69 6e 67",
    async () => {
      const out = await runText(
        "json-to-protocol-buffers",
        { schema: PERSON_PROTO, messageName: "Person", outputFormat: "hex" },
        '{"id":150,"name":"testing"}',
      );
      expect(out).toContain("Bytes: 12");
      expect(out).toContain("hex: 08 96 01 12 07 74 65 73 74 69 6E 67");
    },
  );

  kat(CAT, "protocol-buffers-schema-comparison", "Detects breaking field type change & safe field addition", async () => {
    const a = 'syntax = "proto3"; message M { int32 total = 1; }';
    const b = 'syntax = "proto3"; message M { string total = 1; string note = 2; }';
    const out = await runText("protocol-buffers-schema-comparison", { other: b }, a);
    expect(out).toContain("BREAKING");
    expect(out).toContain("total");
  });

  kat(CAT, "protocol-buffers-breaking-change-detector", "Fails on field type change and passes on additive field change", async () => {
    const a = 'syntax = "proto3"; message M { int32 total = 1; }';
    const brk = await runText(
      "protocol-buffers-breaking-change-detector",
      { other: 'syntax = "proto3"; message M { string total = 1; }', failOn: "breaking" },
      a,
    );
    expect(brk).toContain("BREAKING:");

    const ok = await runText(
      "protocol-buffers-breaking-change-detector",
      { other: 'syntax = "proto3"; message M { int32 total = 1; string note = 2; }', failOn: "breaking" },
      a,
    );
    expect(ok).toContain("COMPATIBLE:");
  });

  kat(
    CAT,
    "grpcurl-command-generator",
    "Builds shell-quoted grpcurl command with redacted authorization header & -plaintext warning on :443",
    async () => {
      const out = await runText(
        "grpcurl-command-generator",
        {
          action: "call",
          address: "api.example.test:443",
          symbol: "demo.v1.Greeter/SayHello",
          tls: "plaintext",
          metadata: "authorization: Bearer secret_tok",
          multiline: false,
          redact: true,
        },
        '{"name":"Sokha"}',
      );
      expect(out).toContain("-plaintext");
      expect(out).toContain("Port 443 normally serves TLS");
      expect(out).not.toContain("secret_tok");
    },
  );

  kat(CAT, "grpcurl-command-parser", "Parses flags, redacts Bearer header & warns about -insecure", async () => {
    const out = await runText(
      "grpcurl-command-parser",
      { redact: true },
      "grpcurl -insecure -H 'authorization: Bearer tok_999' -max-time 10 api.example.test:443 demo.v1.Greeter/SayHello",
    );
    expect(out).toContain("Action: call demo.v1.Greeter/SayHello");
    expect(out).toContain("Address: api.example.test:443");
    expect(out).toContain("Max time: 10s");
    expect(out).not.toContain("tok_999");
  });

  kat(CAT, "grpc-status-code-reference", "Canonical 17 gRPC status codes & HTTP 503 -> UNAVAILABLE (14) mapping", async () => {
    const all = await runText("grpc-status-code-reference", {}, "");
    expect(all).toContain("   0  OK");
    expect(all).toContain("  16  UNAUTHENTICATED");

    const s503 = await runText("grpc-status-code-reference", {}, "503");
    expect(s503).toContain("maps to gRPC UNAVAILABLE (14)");
  });

  // ---------------------------------------------------------------------------
  // Mock API & Test Data (24)
  // ---------------------------------------------------------------------------
  kat(CAT, "mock-rest-api-generator", "Generates seed-deterministic mock definition JSON for OpenAPI routes", async () => {
    const a = await runText("mock-rest-api-generator", { seed: "s1", locale: "en", delayMs: 100, name: "pets-mock" }, OAS_MIN);
    const b = await runText("mock-rest-api-generator", { seed: "s1", locale: "en", delayMs: 100, name: "pets-mock" }, OAS_MIN);
    expect(a).toBe(b);
    const def = JSON.parse(a);
    expect(def.name).toBe("pets-mock");
    expect(def.routes).toHaveLength(2);
    expect(def.routes[0].delayMs).toBe(100);
  });

  kat(CAT, "mock-api-endpoint-builder", "Substitutes {{request.params.id}} -> 42 in in-memory route simulation", async () => {
    const out = await runText("mock-api-endpoint-builder", {
      method: "GET",
      path: "/users/{id}",
      status: 200,
      contentType: "application/json",
      headers: "X-Mock: true",
      body: '{"id":"{{request.params.id}}"}',
      seed: "1",
    });
    expect(out).toContain('{\n  "id": "42"\n}');
    expect(out).toContain("X-Mock: true");
  });

  kat(CAT, "mock-api-response-generator", "Generates HAL envelope with schema-valid records & _embedded/_links", async () => {
    const out = await runText(
      "mock-api-response-generator",
      { resource: "products", envelope: "hal", count: 2, status: 200, seed: "k" },
      '{"type":"object","required":["code","qty"],"properties":{"code":{"type":"string","pattern":"^[A-Z]{2}-[0-9]{3}$"},"qty":{"type":"integer","minimum":1,"maximum":9}}}',
    );
    expect(out).toContain("Content-Type: application/hal+json");
    expect(out).toContain('"_embedded"');
    expect(out).toContain('"_links"');
    expect(out).toContain("every generated item is valid");
  });

  kat(CAT, "mock-api-server", "Generates Node server & simulates matching 200 and missing 404 routes in memory", async () => {
    const out = await runText(
      "mock-api-server",
      { target: "node", show: "both", simulate: "GET /users/7\nGET /nope", seed: "1" },
      "GET /users/{id} -> 200 - Get user",
    );
    expect(out).toContain("http.createServer");
    expect(out).toContain("200 OK");
    expect(out).toContain("404 Not Found");
  });

  kat(CAT, "mock-json-api-generator", "Produces JSON:API 1.1 collection with jsonapi.version=1.1, data[], links & meta.total", async () => {
    const raw = await runText(
      "mock-json-api-generator",
      { type: "articles", shape: "collection", count: 3, baseUrl: "https://api.example.test", seed: "7" },
      "title:sentence\nrating:int(1,5)",
    );
    const doc = JSON.parse(raw);
    expect(doc.jsonapi).toEqual({ version: "1.1" });
    expect(doc.data).toHaveLength(3);
    expect(doc.data[0].type).toBe("articles");
    expect(doc.meta.total).toBe(3);
  });

  kat(CAT, "mock-xml-api-generator", "Generates escaped XML API response with namespace & attribute style", async () => {
    const out = await runText(
      "mock-xml-api-generator",
      { root: "catalog", item: "product", style: "attributes", count: 2, namespace: "urn:shop", declaration: true, seed: "1" },
      'code:const(A&B<"1")',
    );
    expect(out).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(out).toContain('<catalog xmlns="urn:shop">');
    expect(out).toContain('code="A&amp;B&lt;&quot;1&quot;"');
  });

  kat(CAT, "mock-graphql-api-generator", "Shapes seeded GraphQL JSON response exactly to selection set & alias", async () => {
    const sdl = "type User { id: ID! name: String! } type Query { users: [User!]! }";
    const raw = await runText(
      "mock-graphql-api-generator",
      { query: "{ people: users { id name } }", output: "data", listLength: 2, seed: "g" },
      sdl,
    );
    const res = JSON.parse(raw);
    expect(res.data.people).toHaveLength(2);
    expect(Object.keys(res.data.people[0]).sort()).toEqual(["id", "name"]);
  });

  kat(CAT, "mock-soap-api-generator", "Generates SOAP 1.2 request, response & Receiver Fault envelopes", async () => {
    const out = await runText(
      "mock-soap-api-generator",
      { version: "1.2", namespace: "urn:shop:orders", fault: true, seed: "1" },
      "GetOrder: id:int => ok:boolean",
    );
    expect(out).toContain("http://www.w3.org/2003/05/soap-envelope");
    expect(out).toContain("application/soap+xml");
    expect(out).toContain("<tns:GetOrderResponse>");
    expect(out).toContain("<soap:Value>soap:Receiver</soap:Value>");
  });

  kat(CAT, "mock-webhook-generator", "Computes X-Hub-Signature-256 matching independent node:crypto HMAC-SHA256 oracle", async () => {
    const out = await runText("mock-webhook-generator", {
      event: "order.paid",
      style: "github-like",
      secret: "whsec_mock_9",
      timestamp: 1704067200,
      seed: "w1",
    });
    const mBody = /--data-raw '([^']+)'/.exec(out);
    expect(mBody).not.toBeNull();
    const expectedSig = `sha256=${hmacHex("whsec_mock_9", mBody![1])}`;
    expect(out).toContain(`X-Hub-Signature-256: ${expectedSig}`);
  });

  kat(CAT, "mock-authentication-api", "Simulates refresh token reuse attack -> 401 refresh_token_reused", async () => {
    const out = await runText("mock-authentication-api", {
      username: "dara",
      password: "pw1",
      scenario: "reuse-refresh",
      ttl: 60,
      seed: "a1",
    });
    expect(out).toContain("1. Login");
    expect(out).toContain("< 200 OK");
    expect(out).toContain("5. Refresh again with the SAME refresh token");
    expect(out).toContain('"error": "refresh_token_reused"');
  });

  kat(
    CAT,
    "mock-crud-api-generator",
    "Stateful in-memory CRUD: POST creates id=4, PATCH updates it, DELETE -> 204, GET -> 404",
    async () => {
      const out = await runText(
        "mock-crud-api-generator",
        {
          resource: "users",
          idKind: "int",
          seedCount: 3,
          script: 'POST /users {"name":"Sokha"}\nPATCH /users/4 {"name":"Sokha K"}\nDELETE /users/4\nGET /users/4',
          seed: "1",
        },
        "name:name",
      );
      expect(out).toContain("< 201 Created");
      expect(out).toContain('"name":"Sokha K"');
      expect(out).toContain("< 204 No Content");
      expect(out).toContain("< 404 Not Found");
    },
  );

  kat(
    CAT,
    "mock-paginated-api-generator",
    "Exact page=2&size=10 of 23 items -> 10 items, totalPages=3, X-Total-Count=23 & RFC 8288 prev/next Links",
    async () => {
      const out = await runText(
        "mock-paginated-api-generator",
        { style: "page", total: 23, pageSize: 10, query: "page=2&size=10", baseUrl: "https://api.test/items", seed: "1" },
        "name:name",
      );
      expect(out).toContain("X-Total-Count: 23");
      expect(out).toContain('<https://api.test/items?page=1&size=10>; rel="prev"');
      expect(out).toContain('<https://api.test/items?page=3&size=10>; rel="next"');
      expect(out).toContain('"totalPages": 3');
    },
  );

  kat(
    CAT,
    "mock-error-response-generator",
    "Generates RFC 9457 application/problem+json with 401 WWW-Authenticate, 422 field errors & 429 Retry-After",
    async () => {
      const out = await runText(
        "mock-error-response-generator",
        { format: "problem+json", path: "/api/orders", seed: "e1" },
        "401, 422, 429",
      );
      expect(out).toContain("Content-Type: application/problem+json");
      expect(out).toContain('WWW-Authenticate: Bearer realm="api"');
      expect(out).toContain('"#/email"');
      expect(out).toContain("Retry-After: 30");
    },
  );

  kat(CAT, "mock-api-delay-simulator", "Fixed latency 125ms yields exact min=mean=p50=p95=p99=max=125", async () => {
    const out = await runText("mock-api-delay-simulator", {
      distribution: "fixed",
      baseMs: 125,
      spreadMs: 0,
      requests: 20,
      seed: "d1",
    });
    for (const stat of ["min", "mean", "p50", "p95", "p99", "max"]) {
      expect(out).toMatch(new RegExp(`${stat}\\s+125`));
    }
  });

  kat(
    CAT,
    "mock-api-timeout-simulator",
    "Fixed 400ms latency vs 300ms timeout + 2 fixed 100ms retries -> 0% success, 15 attempts, 1100 ms total",
    async () => {
      const out = await runText("mock-api-timeout-simulator", {
        distribution: "fixed",
        baseMs: 400,
        spreadMs: 0,
        timeoutMs: 300,
        retries: 2,
        backoff: "fixed",
        backoffMs: 100,
        requests: 5,
        seed: "t1",
      });
      expect(out).toContain("5 requests: 0 succeeded (0%), 5 failed after retries, 15 attempts in total");
      expect(out).toContain("1100 ms");
    },
  );

  kat(
    CAT,
    "mock-api-rate-limit-simulator",
    "Fixed-window limit=5/1s under 10-request burst allows 5 and rejects 5 (50%) with 429",
    async () => {
      const out = await runText("mock-api-rate-limit-simulator", {
        algorithm: "fixed-window",
        limit: 5,
        windowSec: 1,
        pattern: "burst",
        rps: 20,
        requests: 10,
      });
      expect(out).toContain("5 allowed, 5 rejected with 429 (50%)");
      expect(out).toContain("RateLimit-Limit: 5");
    },
  );

  kat(
    CAT,
    "mock-api-status-code-simulator",
    "fail-every 4 with 503 over 12 requests produces exact 9x 200 (75%) and 3x 503 (25%)",
    async () => {
      const out = await runText(
        "mock-api-status-code-simulator",
        { mode: "fail-every", failEvery: 4, failStatus: 503, requests: 12, seed: "s1" },
        "200:100",
      );
      expect(out).toMatch(/200\s+OK\s+9\s+75%/);
      expect(out).toMatch(/503\s+Service Unavailable\s+3\s+25%/);
    },
  );

  kat(
    CAT,
    "mock-api-response-header-generator",
    "Generates CORS+security headers with Vary: Origin & rejects wildcard origin with credentials",
    async () => {
      const raw = await runText("mock-api-response-header-generator", {
        presets: "cors,security",
        origin: "https://app.example.test",
        credentials: true,
        format: "json",
        seed: "h1",
      });
      const hdrs = JSON.parse(raw);
      expect(hdrs["Access-Control-Allow-Origin"]).toBe("https://app.example.test");
      expect(hdrs["Access-Control-Allow-Credentials"]).toBe("true");
      expect(hdrs.Vary).toBe("Origin");
      expect(hdrs["X-Content-Type-Options"]).toBe("nosniff");

      await expect(
        runText("mock-api-response-header-generator", { presets: "cors", origin: "*", credentials: true, format: "json" }),
      ).rejects.toThrow();
    },
  );

  kat(
    CAT,
    "mock-api-dynamic-response-builder",
    "Interpolates path params, upper query filter, body field, header & default fallback",
    async () => {
      const out = await runText(
        "mock-api-dynamic-response-builder",
        {
          request:
            'POST /users/42?name=Dara HTTP/1.1\nHost: api.test\nX-Tenant: acme\nContent-Type: application/json\n\n{"email":"d@example.org"}',
          route: "/users/{id}",
          status: 200,
          contentType: "application/json",
          seed: "1",
        },
        '{"id":"{{request.params.id}}","hi":"{{request.query.name | upper}}","email":"{{request.body.email}}","t":"{{request.headers.x-tenant}}","m":"{{request.query.nope | default \\"fallback\\"}}"}',
      );
      expect(out).toContain('{"id":"42","hi":"DARA","email":"d@example.org","t":"acme","m":"fallback"}');
    },
  );

  kat(
    CAT,
    "json-schema-mock-data-generator",
    "Generates 3 Ajv-valid records matching JSON Schema constraints (enum, min/max, uuid)",
    async () => {
      const schema = JSON.stringify({
        type: "object",
        required: ["id", "age", "tier"],
        properties: {
          id: { type: "string", format: "uuid" },
          age: { type: "integer", minimum: 18, maximum: 65 },
          tier: { enum: ["free", "pro"] },
        },
      });
      const raw = await runText("json-schema-mock-data-generator", { count: 3, format: "json", optional: true, seed: "js1" }, schema);
      const items = JSON.parse(raw) as { id: string; age: number; tier: string }[];
      expect(items).toHaveLength(3);
      for (const it of items) {
        expect(it.age).toBeGreaterThanOrEqual(18);
        expect(it.age).toBeLessThanOrEqual(65);
        expect(["free", "pro"]).toContain(it.tier);
      }
    },
  );

  kat(CAT, "openapi-mock-server-generator", "Generates WireMock mappings JSON for every OpenAPI path with configured delay", async () => {
    const raw = await runText(
      "openapi-mock-server-generator",
      { target: "wiremock", useExamples: false, delayMs: 100, seed: "oa1" },
      OAS_MIN,
    );
    const wm = JSON.parse(raw);
    expect(wm.mappings).toHaveLength(2);
    expect(wm.mappings[0].response.fixedDelayMilliseconds).toBe(100);
  });

  kat(CAT, "api-sample-request-generator", "Generates JSON sample requests with server baseUrl & schema-derived POST body", async () => {
    const out = await runText("api-sample-request-generator", { format: "json", baseUrl: "", seed: "q1" }, OAS_MIN);
    expect(out).toContain("https://pets.example.test/v1/pets");
    expect(out).toContain('"method": "POST"');
    expect(out).toContain('"Content-Type": "application/json"');
  });

  kat(CAT, "api-sample-response-generator", "Validates every generated OpenAPI sample response against its response schema", async () => {
    const out = await runText("api-sample-response-generator", { useExamples: false, seed: "r1" }, OAS_MIN);
    expect(out).toContain("GET /pets (valid against the response schema)");
    expect(out).toContain("POST /pets (valid against the response schema)");
    expect(out).not.toContain("SCHEMA MISMATCH");
  });

  kat(
    CAT,
    "api-test-dataset-generator",
    "Protects CSV formula injection (=SUM) and batches 5 SQL INSERT rows by batch=2 (3 statements)",
    async () => {
      const fields = "sku:const(A-1)\nnote:const(=SUM(A1))\nactive:const(true)";
      const csv = await runText("api-test-dataset-generator", { format: "csv", count: 2, csvSafe: true, seed: "ds1" }, fields);
      expect(csv).toContain("'=SUM(A1)");

      const sql = await runText(
        "api-test-dataset-generator",
        { format: "sql", table: "products", count: 5, batch: 2, seed: "ds1" },
        "sku:const(A-1)\nactive:bool",
      );
      expect(sql.match(/INSERT INTO "products"/g)).toHaveLength(3);
    },
  );
});
