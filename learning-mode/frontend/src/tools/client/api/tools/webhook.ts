/* API Tools: webhook tools (WEBHOOK_TOOLS). Builders, senders, provider testers, payload and signature generators live here; the local
 * inspectors (receiver, listener, history, replay ...) are in webhook-2.ts. A browser cannot receive inbound HTTP: see core/webhook.ts. */
import type { Opts } from "../../shared/opts";
import { toCurl, toRawHttp, type HeaderPair } from "../core/request";
import { NET_OPTIONS, netOut, runNet } from "../core/rpcnet";
import { opt } from "../core/soap";
import {
  defineTool,
  fail,
  fromBoth,
  jsonOut,
  out,
  selectOpt,
  type ApiOption,
  type ApiTool,
  type ApiToolMap,
  type Pair,
} from "../core/spec";
import { parseHeaderLines } from "../core/soap";
import {
  HMAC_ALGS,
  PROVIDERS,
  buildDelivery,
  diagnoseHmac,
  eventFor,
  eventNames,
  parseCapture,
  detectProvider,
  rng,
  signHeaders,
  verifyDelivery,
  type Delivery,
  type HmacAlg,
  type Provider,
} from "../core/webhook";
import { WEBHOOK_INSPECTOR_TOOLS } from "./webhook-2";
import {
  NET_LIMIT,
  SECRET_NOTE,
  eventOpt,
  genericFrom,
  genericOpts,
  headersOpt,
  payloadInput,
  providerOf,
  providerOpt,
  secretOpt,
  seedOpt,
  shown,
  specOf,
  tsFrom,
  tsOpt,
  urlOpt,
} from "./webhook-common";

async function deliveryOf(o: Opts, text: string, provider: Provider): Promise<Delivery> {
  if (text.trim() && provider !== "discord") {
    try {
      JSON.parse(text);
    } catch {
      if (provider !== "generic")
        fail("BAD_JSON", [
          "The body is not valid JSON; webhook providers send JSON.",
          "body មិនមែនជា JSON ត្រឹមត្រូវទេ៖ អ្នកផ្ញើ webhook ផ្ញើ JSON។",
        ]);
    }
  }
  return buildDelivery({
    provider,
    event: o.str("event", "") ?? "",
    secret: o.str("secret", "") ?? "",
    seed: o.str("seed", "1") ?? "1",
    ts: tsFrom(o),
    body: text,
    generic: genericFrom(o),
  });
}

const hasStatus = (r: Awaited<ReturnType<typeof runNet>>): number | null => (r.result && !("failed" in r.result) ? r.result.status : null);

function judge(provider: Provider, d: Delivery, r: Awaited<ReturnType<typeof runNet>>): string {
  const lines: string[] = ["", "=== Checks ==="];
  if (!r.sent)
    return (
      lines
        .concat([
          "Not evaluated in a dry run. After a real send these checks run:",
          `- the endpoint answers with a 2xx status (${provider === "discord" ? "Discord answers 204 No Content, or 200 with ?wait=true" : provider === "slack" && d.event === "url_verification" ? "and echoes the challenge value" : "any 2xx"})`,
          "- the answer arrives within a few seconds (senders time out after 3 to 30 seconds)",
        ])
        .join("\n") + "\n"
    );
  const st = hasStatus(r);
  if (st === null) return lines.concat(["FAIL  no response was read (see the failure above)"]).join("\n") + "\n";
  const res = r.result as Exclude<typeof r.result, undefined | { failed: true }>;
  const ok = st >= 200 && st < 300;
  lines.push(
    `${ok ? "PASS" : "FAIL"}  HTTP ${st} ${ok ? "is a 2xx acknowledgement" : "is not a 2xx: the sender would count this delivery as failed and retry"}`,
  );
  lines.push(`${res.timeMs <= 3000 ? "PASS" : "WARN"}  answered in ${res.timeMs} ms (acknowledge fast, process later)`);
  if (provider === "slack" && d.event === "url_verification") {
    const challenge = (JSON.parse(d.body) as { challenge?: string }).challenge ?? "";
    lines.push(`${res.bodyText.includes(challenge) ? "PASS" : "FAIL"}  the response contains the challenge value`);
  }
  r.meta.pass = ok;
  return lines.join("\n") + "\n";
}

export const WEBHOOK_SEND_TOOLS: ApiToolMap = {
  "webhook-request-builder": defineTool({
    nameKh: "កម្មវិធីបង្កើត Webhook Request",
    desc: [
      "Builds a complete webhook delivery without sending it: provider-style headers, JSON body (generated or yours), the signature header, the raw HTTP request and cURL.",
      "បង្កើតការបញ្ជូន webhook ពេញលេញដោយមិនផ្ញើ៖ ក្បាលបែប provider body JSON (បានបង្កើត ឬរបស់អ្នក) ក្បាលហត្ថលេខា សំណើ HTTP ដើម និង cURL។",
    ],
    use: [
      "Use it to prepare the exact request a provider would send to your endpoint, then replay it from a terminal.",
      "ប្រើដើម្បីរៀបចំសំណើពិតប្រាកដដែល provider នឹងផ្ញើទៅ endpoint របស់អ្នក ហើយបញ្ជូនឡើងវិញពី terminal។",
    ],
    kind: "builder",
    sensitive: true,
    ui: { inputLanguage: "json", outputLanguage: "text" },
    options: [
      payloadInput(),
      providerOpt(),
      eventOpt(),
      urlOpt("https://example.com/webhooks/incoming"),
      secretOpt(),
      seedOpt,
      tsOpt,
      headersOpt,
      ...genericOpts,
    ],
    samples: [
      { input: "", options: { provider: "github", event: "push", secret: "It's a Secret to Everybody" } },
      {
        input: '{"id":"evt_1","type":"order.created","data":{"order_id":1001}}',
        options: { provider: "generic", secret: "s3cret", signTimestamp: true, sigPrefix: "v1=", headers: "X-Tenant: acme" },
      },
    ],
    limits: [SECRET_NOTE[0], SECRET_NOTE[1]],
    related: ["webhook-sender", "webhook-signature-generator", "webhook-payload-generator"],
    run: fromBoth(async (text, o) => {
      const p = providerOf(o);
      const d = await deliveryOf(o, text, p);
      const spec = specOf(o.str("url", "")!, d, parseHeaderLines(o.str("headers", "")));
      const body = [
        `# ${p} ${d.event}`,
        "",
        "# Headers",
        ...spec.headers.map((h) => `${h.name}: ${h.value}`),
        "",
        "# Body",
        d.body,
        "",
        "# How the signature is computed",
        ...d.steps.map((s) => `- ${s}`),
        "",
        "# Raw HTTP request",
        toRawHttp(shown(spec, true)),
        "",
        "# cURL",
        toCurl(shown(spec, true), { multiline: true, redact: true }),
        "",
      ];
      return out(body.join("\n"), "webhook-request.txt", "text/plain", {
        provider: p,
        event: d.event,
        signed: d.steps.length > 1 || d.headers.length > 2,
      });
    }, false),
  }),

  "webhook-sender": defineTool({
    nameKh: "កម្មវិធីផ្ញើ Webhook",
    desc: [
      "Sends a webhook delivery from your browser to a URL you control: provider-style headers, the HMAC signature header added for you, the answer and the cURL equivalent.",
      "ផ្ញើការបញ្ជូន webhook ពីកម្មវិធីរុករករបស់អ្នកទៅ URL ដែលអ្នកគ្រប់គ្រង៖ ក្បាលបែប provider ក្បាលហត្ថលេខា HMAC ត្រូវបានបន្ថែមឱ្យ ចម្លើយ និង cURL ស្មើគ្នា។",
    ],
    use: [
      "Use it to fire a signed test event at your own staging endpoint and see how it answers.",
      "ប្រើដើម្បីផ្ញើ event សាកល្បងដែលមានហត្ថលេខាទៅ endpoint staging របស់អ្នក ហើយមើលពីរបៀបដែលវាឆ្លើយ។",
    ],
    kind: "network",
    sensitive: true,
    ui: { inputLanguage: "json", outputLanguage: "text" },
    options: [
      payloadInput(),
      providerOpt(),
      eventOpt(),
      urlOpt("https://example.com/webhooks/incoming"),
      secretOpt(),
      seedOpt,
      tsOpt,
      headersOpt,
      ...genericOpts,
      ...NET_OPTIONS,
    ],
    samples: [
      { input: '{"hello":"world"}', options: { dryRun: true, secret: "s3cret" } },
      {
        input: "",
        options: { dryRun: true, provider: "stripe", event: "invoice.paid", secret: "whsec_test_secret", headers: "X-Debug: 1" },
      },
    ],
    limits: NET_LIMIT,
    tips: [SECRET_NOTE],
    related: ["webhook-tester", "webhook-request-builder", "webhook-replay-tool"],
    run: fromBoth(async (text, o) => {
      const p = providerOf(o);
      const d = await deliveryOf(o, text, p);
      const spec = specOf(o.str("url", "")!, d, parseHeaderLines(o.str("headers", "")));
      const r = await runNet(spec, o, { title: ["Webhook Sender", "Webhook Sender"], note: SECRET_NOTE });
      return netOut({ ...r, text: r.text + `\nSignature: ${d.steps[0] ?? ""}\n` }, "webhook-send.txt");
    }, false),
  }),
};

interface TesterCfg {
  slug: string;
  provider: Provider | "any";
  nameKh: string;
  desc: Pair;
  use: Pair;
  extra?: ApiOption[];
  samples: ApiTool["samples"];
  limits?: Pair;
  related: string[];
  defaultUrl: string;
}

function testerTool(c: TesterCfg): ApiTool {
  const fixed = c.provider !== "any" ? c.provider : null;
  return defineTool({
    nameKh: c.nameKh,
    desc: c.desc,
    use: c.use,
    kind: "network",
    sensitive: true,
    ui: { inputLanguage: "json", outputLanguage: "text" },
    options: [
      payloadInput(),
      ...(fixed ? [] : [providerOpt()]),
      opt(
        "event",
        "text",
        fixed && fixed !== "discord" ? eventNames(fixed)[0] : "",
        `Event to simulate. ${fixed ? `Known: ${eventNames(fixed).join(", ")}.` : "Empty uses the first event of the provider."}`,
        `event ដែលត្រូវក្លែង។ ${fixed ? `ដែលស្គាល់៖ ${eventNames(fixed).join(", ")}។` : "ទទេប្រើ event ដំបូងរបស់ provider។"}`,
      ),
      urlOpt(c.defaultUrl),
      secretOpt(),
      seedOpt,
      tsOpt,
      headersOpt,
      ...(fixed === "generic" || c.provider === "any" ? genericOpts : []),
      ...(c.extra ?? []),
      ...NET_OPTIONS,
    ],
    samples: c.samples,
    limits: c.limits ?? NET_LIMIT,
    tips: [SECRET_NOTE],
    related: c.related,
    run: fromBoth(async (text, o) => {
      const p = fixed ?? providerOf(o);
      let body = text;
      if (p === "discord" && !body.trim()) {
        const embed = o.str("embedTitle", "") ?? "";
        const payload: Record<string, unknown> = { content: o.str("content", "Hello from the Discord webhook tester") };
        if (o.str("username", "")) payload.username = o.str("username", "");
        if (embed) payload.embeds = [{ title: embed, description: o.str("embedText", "") || undefined, color: 5763719 }];
        body = JSON.stringify(payload);
      } else if (p === "slack" && o.str("mode", "events") === "incoming" && !body.trim())
        body = JSON.stringify({ text: o.str("text", "Hello from the Slack webhook tester") });
      const slackIncoming = p === "slack" && o.str("mode", "events") === "incoming";
      const d = await buildDelivery({
        provider: slackIncoming ? "discord" : p,
        event: slackIncoming ? "message" : (o.str("event", "") ?? ""),
        secret: o.str("secret", "") ?? "",
        seed: o.str("seed", "1") ?? "1",
        ts: tsFrom(o),
        body,
        generic: genericFrom(o),
      });
      const spec = specOf(o.str("url", "")!, d, parseHeaderLines(o.str("headers", "")));
      const r = await runNet(spec, o, { title: [`${c.slug}`, `${c.slug}`], note: SECRET_NOTE });
      return netOut(
        { ...r, text: r.text + `\nSignature: ${d.steps[0] ?? ""}\n` + judge(slackIncoming ? "discord" : p, d, r) },
        `${c.slug}.txt`,
      );
    }, false),
  });
}

export const WEBHOOK_TESTER_TOOLS: ApiToolMap = {
  "webhook-tester": testerTool({
    slug: "webhook-tester",
    provider: "any",
    nameKh: "កម្មវិធីសាកល្បង Webhook",
    desc: [
      "Fires a provider-shaped event (GitHub, GitLab, Stripe, Slack, Discord or generic) at your endpoint and checks the answer: a 2xx status, a fast reply and, for Slack, the challenge echo.",
      "ផ្ញើ event ដែលមានរូបរាងរបស់ provider (GitHub, GitLab, Stripe, Slack, Discord ឬ generic) ទៅ endpoint របស់អ្នក ហើយពិនិត្យចម្លើយ៖ status 2xx ការឆ្លើយលឿន ហើយសម្រាប់ Slack ការឆ្លុះ challenge។",
    ],
    use: [
      "Use it as the one-stop test of a webhook endpoint when you do not want to trigger real events at the provider.",
      "ប្រើជាការសាកល្បង endpoint webhook ទាំងអស់ក្នុងមួយ ពេលអ្នកមិនចង់បង្កើត event ពិតនៅ provider។",
    ],
    samples: [
      { input: "", options: { dryRun: true, provider: "github", event: "ping", secret: "s3cret" } },
      {
        input: "",
        options: {
          dryRun: true,
          provider: "slack",
          event: "url_verification",
          secret: "8f742231b10e8888abcd99yyyzzz85a5",
          url: "http://localhost:3000/slack/events",
        },
      },
    ],
    related: ["generic-webhook-tester", "webhook-sender", "webhook-event-simulator"],
    defaultUrl: "https://example.com/webhooks/incoming",
  }),
  "generic-webhook-tester": testerTool({
    slug: "generic-webhook-tester",
    provider: "generic",
    nameKh: "កម្មវិធីសាកល្បង Generic Webhook",
    desc: [
      "Tests any custom webhook endpoint with a configurable HMAC scheme: header name, algorithm, encoding, prefix and optional signed timestamp.",
      "សាកល្បង endpoint webhook ផ្ទាល់ខ្លួនណាមួយដោយប្រើគ្រោងការណ៍ HMAC ដែលអាចកំណត់បាន៖ ឈ្មោះក្បាល ក្បួន ការអ៊ិនកូដ បុព្វបទ និង timestamp ចុះហត្ថលេខាជាជម្រើស។",
    ],
    use: [
      "Use it for your own or a SaaS vendor's webhook that is not GitHub, GitLab, Stripe, Slack or Discord.",
      "ប្រើសម្រាប់ webhook របស់អ្នក ឬអ្នកលក់ SaaS ដែលមិនមែន GitHub, GitLab, Stripe, Slack ឬ Discord។",
    ],
    samples: [
      { input: '{"type":"ping"}', options: { dryRun: true, secret: "s3cret" } },
      {
        input: "",
        options: {
          dryRun: true,
          event: "order.created",
          secret: "k",
          sigHeader: "X-Signature",
          sigEncoding: "base64",
          sigPrefix: "",
          signTimestamp: true,
        },
      },
    ],
    related: ["webhook-tester", "webhook-hmac-validator", "webhook-signature-generator"],
    defaultUrl: "https://example.com/webhooks/incoming",
  }),
  "github-webhook-tester": testerTool({
    slug: "github-webhook-tester",
    provider: "github",
    nameKh: "កម្មវិធីសាកល្បង GitHub Webhook",
    desc: [
      "Sends a GitHub-style event (ping, push, pull_request, issues, release) with X-GitHub-Event, X-GitHub-Delivery and the X-Hub-Signature-256 HMAC header.",
      "ផ្ញើ event បែប GitHub (ping, push, pull_request, issues, release) ជាមួយ X-GitHub-Event, X-GitHub-Delivery និងក្បាល HMAC X-Hub-Signature-256។",
    ],
    use: [
      "Use it to test a GitHub webhook receiver without pushing commits or opening pull requests.",
      "ប្រើដើម្បីសាកល្បង receiver របស់ GitHub webhook ដោយមិនចាំបាច់ push commit ឬបើក pull request។",
    ],
    samples: [
      { input: "", options: { dryRun: true, event: "push", secret: "It's a Secret to Everybody" } },
      {
        input: '{"zen":"Keep it logically awesome."}',
        options: { dryRun: true, event: "ping", secret: "s3cret", url: "http://localhost:3000/github" },
      },
    ],
    related: ["webhook-signature-validator", "webhook-endpoint-generator", "gitlab-webhook-tester"],
    defaultUrl: "https://example.com/webhooks/github",
  }),
  "gitlab-webhook-tester": testerTool({
    slug: "gitlab-webhook-tester",
    provider: "gitlab",
    nameKh: "កម្មវិធីសាកល្បង GitLab Webhook",
    desc: [
      "Sends a GitLab-style event (Push Hook, Merge Request Hook, Issue Hook, Pipeline Hook) with X-Gitlab-Event and the secret token in X-Gitlab-Token (GitLab does not sign bodies).",
      "ផ្ញើ event បែប GitLab (Push Hook, Merge Request Hook, Issue Hook, Pipeline Hook) ជាមួយ X-Gitlab-Event និង token សម្ងាត់ក្នុង X-Gitlab-Token (GitLab មិនចុះហត្ថលេខា body ទេ)។",
    ],
    use: [
      "Use it to check that your endpoint rejects a wrong token and accepts the right one.",
      "ប្រើដើម្បីពិនិត្យថា endpoint របស់អ្នកបដិសេធ token ខុស ហើយទទួល token ត្រូវ។",
    ],
    samples: [
      { input: "", options: { dryRun: true, event: "Push Hook", secret: "my-gitlab-token" } },
      { input: "", options: { dryRun: true, event: "Pipeline Hook", secret: "t", url: "http://localhost:3000/gitlab" } },
    ],
    related: ["github-webhook-tester", "webhook-signature-validator"],
    defaultUrl: "https://example.com/webhooks/gitlab",
  }),
  "stripe-webhook-tester": testerTool({
    slug: "stripe-webhook-tester",
    provider: "stripe",
    nameKh: "កម្មវិធីសាកល្បង Stripe Webhook",
    desc: [
      "Sends a Stripe-style event object with a Stripe-Signature header (t=timestamp, v1 = HMAC-SHA256 of timestamp.payload) using your endpoint secret (whsec_...).",
      "ផ្ញើវត្ថុ event បែប Stripe ជាមួយក្បាល Stripe-Signature (t=timestamp, v1 = HMAC-SHA256 នៃ timestamp.payload) ដោយប្រើសម្ងាត់ endpoint របស់អ្នក (whsec_...)។",
    ],
    use: [
      "Use it to test signature verification and the replay window of a Stripe endpoint without the Stripe CLI.",
      "ប្រើដើម្បីសាកល្បងការផ្ទៀងផ្ទាត់ហត្ថលេខា និងផ្ទាំងបង្ហាញឡើងវិញនៃ endpoint Stripe ដោយមិនប្រើ Stripe CLI។",
    ],
    samples: [
      { input: "", options: { dryRun: true, event: "payment_intent.succeeded", secret: "whsec_test_secret" } },
      {
        input: "",
        options: {
          dryRun: true,
          event: "checkout.session.completed",
          secret: "whsec_x",
          timestamp: "now",
          url: "http://localhost:4242/webhook",
        },
      },
    ],
    limits: [
      NET_LIMIT[0] + " Payloads are illustrative samples of the documented event shapes, not real Stripe objects.",
      NET_LIMIT[1] + " payload ជាគំរូតាមរូបរាង event ដែលបានចងក្រងឯកសារ មិនមែនវត្ថុ Stripe ពិតទេ។",
    ],
    related: ["webhook-signature-validator", "webhook-endpoint-generator", "webhook-retry-simulator"],
    defaultUrl: "https://example.com/webhooks/stripe",
  }),
  "discord-webhook-tester": testerTool({
    slug: "discord-webhook-tester",
    provider: "discord",
    nameKh: "កម្មវិធីសាកល្បង Discord Webhook",
    desc: [
      "Posts a message to a Discord incoming webhook URL (content, username, optional embed); the token in the URL is hidden in the output and Discord's field limits are respected.",
      "ផ្ញើសារទៅ URL incoming webhook របស់ Discord (content, username, embed ជាជម្រើស)៖ token ក្នុង URL ត្រូវលាក់ក្នុងលទ្ធផល ហើយដែនកំណត់វាលរបស់ Discord ត្រូវបានគោរព។",
    ],
    use: [
      "Use it to send a test notification to a Discord channel and see the status Discord returns (204 on success).",
      "ប្រើដើម្បីផ្ញើការជូនដំណឹងសាកល្បងទៅឆានែល Discord ហើយមើល status ដែល Discord ត្រឡប់ (204 ពេលជោគជ័យ)។",
    ],
    extra: [
      opt(
        "content",
        "text",
        "Hello from the Discord webhook tester",
        "Message text (up to 2000 characters).",
        "អត្ថបទសារ (រហូតដល់ 2000 តួអក្សរ)។",
      ),
      opt(
        "username",
        "text",
        "",
        "Override the webhook's display name (up to 80 characters).",
        "ប្តូរឈ្មោះបង្ហាញរបស់ webhook (រហូតដល់ 80 តួអក្សរ)។",
      ),
      opt("embedTitle", "text", "", "Title of an embed (empty for no embed).", "ចំណងជើងរបស់ embed (ទទេ បើគ្មាន embed)។"),
      opt("embedText", "text", "", "Description of the embed.", "ការពិពណ៌នារបស់ embed។"),
    ],
    samples: [
      {
        input: "",
        options: { dryRun: true, url: "https://discord.com/api/webhooks/123456789012345678/abcDEFghi_token", content: "Deploy finished" },
      },
      {
        input: "",
        options: {
          dryRun: true,
          url: "https://discord.com/api/webhooks/123456789012345678/abcDEFghi_token",
          username: "Deploy Bot",
          embedTitle: "Build #42 passed",
          embedText: "128 tests",
        },
      },
    ],
    limits: [
      NET_LIMIT[0] +
        " Discord's own API does not send CORS headers for every client, so the browser may block the call; the cURL command always works.",
      NET_LIMIT[1] + " API របស់ Discord មិនផ្ញើក្បាល CORS សម្រាប់ client ទាំងអស់ទេ ដូច្នេះកម្មវិធីរុករកអាចរារាំងការហៅ ប៉ុន្តែពាក្យបញ្ជា cURL ដំណើរការជានិច្ច។",
    ],
    related: ["slack-webhook-tester", "webhook-payload-validator"],
    defaultUrl: "https://discord.com/api/webhooks/123456789012345678/abcDEFghi_token",
  }),
  "slack-webhook-tester": testerTool({
    slug: "slack-webhook-tester",
    provider: "slack",
    nameKh: "កម្មវិធីសាកល្បង Slack Webhook",
    desc: [
      "Two modes: post to a Slack incoming webhook URL, or send a signed Events API request (X-Slack-Signature = v0= HMAC of v0:timestamp:body, with X-Slack-Request-Timestamp) to your own endpoint.",
      "របៀបពីរ៖ ផ្ញើទៅ URL incoming webhook របស់ Slack ឬផ្ញើសំណើ Events API ដែលមានហត្ថលេខា (X-Slack-Signature = HMAC v0= នៃ v0:timestamp:body ជាមួយ X-Slack-Request-Timestamp) ទៅ endpoint របស់អ្នក។",
    ],
    use: [
      "Use it to test a Slack app request URL (including the url_verification challenge) or to post a notification.",
      "ប្រើដើម្បីសាកល្បង request URL របស់កម្មវិធី Slack (រួមទាំង challenge url_verification) ឬផ្ញើការជូនដំណឹង។",
    ],
    extra: [
      selectOpt("mode", ["events", "incoming"], "events", [
        "events: signed Events API request to your endpoint; incoming: post to a Slack incoming webhook URL.",
        "events៖ សំណើ Events API មានហត្ថលេខាទៅ endpoint របស់អ្នក incoming៖ ផ្ញើទៅ URL incoming webhook របស់ Slack។",
      ]),
      opt("text", "text", "Hello from the Slack webhook tester", "Message text in incoming mode.", "អត្ថបទសារក្នុងរបៀប incoming។"),
    ],
    samples: [
      {
        input: "",
        options: {
          dryRun: true,
          event: "url_verification",
          secret: "8f742231b10e8888abcd99yyyzzz85a5",
          url: "http://localhost:3000/slack/events",
        },
      },
      {
        input: "",
        options: {
          dryRun: true,
          mode: "incoming",
          url: "https://hooks.slack.com/services/T00000000/B00000000/REPLACE_WITH_TOKEN",
          text: "Deploy finished",
        },
      },
    ],
    related: ["webhook-signature-validator", "discord-webhook-tester", "webhook-response-generator"],
    defaultUrl: "https://example.com/slack/events",
  }),
};

export const WEBHOOK_GEN_TOOLS: ApiToolMap = {
  "webhook-payload-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត Webhook Payload",
    desc: [
      "Generates an event payload by provider and event from the documented shapes (GitHub, GitLab, Stripe, Slack, Discord, generic) with deterministic ids from a seed.",
      "បង្កើត payload របស់ event តាម provider និង event ពីរូបរាងដែលបានចងក្រងឯកសារ (GitHub, GitLab, Stripe, Slack, Discord, generic) ជាមួយ id ថេរពី seed។",
    ],
    use: [
      "Use it to get realistic fixtures for unit tests of your webhook handler.",
      "ប្រើដើម្បីទទួលបាន fixture ស្មើពិតសម្រាប់ unit test របស់ handler webhook របស់អ្នក។",
    ],
    kind: "generator",
    ui: { outputLanguage: "json" },
    options: [
      {
        name: "input",
        type: "textarea",
        required: false,
        default: "",
        desc: ["Not used; choose provider and event below.", "មិនប្រើទេ ជ្រើស provider និង event ខាងក្រោម។"],
      },
      providerOpt("github"),
      eventOpt(),
      seedOpt,
      tsOpt,
      opt("pretty", "boolean", true, "Indent the JSON.", "ចូលបន្ទាត់ JSON។"),
    ],
    samples: [
      { input: "", options: { provider: "github", event: "pull_request" } },
      { input: "", options: { provider: "stripe", event: "invoice.paid", seed: "42", pretty: false } },
    ],
    limits: [
      "Payloads follow the documented top-level shapes with the commonly used fields; real events carry many more fields.",
      "payload ធ្វើតាមរូបរាងកម្រិតកំពូលដែលបានចងក្រងឯកសារ ជាមួយវាលដែលប្រើញឹកញាប់ ហើយ event ពិតមានវាលច្រើនជាងនេះ។",
    ],
    related: ["webhook-event-simulator", "webhook-payload-validator", "webhook-request-builder"],
    run: fromBoth(async (_t, o) => {
      const p = providerOf(o, "github");
      const d = await buildDelivery({ provider: p, event: o.str("event", "") ?? "", seed: o.str("seed", "1") ?? "1", ts: tsFrom(o) });
      const json = JSON.parse(d.body) as unknown;
      return out(
        JSON.stringify(json, null, o.bool("pretty", true) ? 2 : 0) + "\n",
        `${p}-${d.event.replace(/\W+/g, "-")}.json`,
        "application/json",
        { provider: p, event: d.event },
      );
    }, false),
  }),

  "webhook-event-simulator": defineTool({
    nameKh: "កម្មវិធីក្លែងធ្វើព្រឹត្តិការណ៍ Webhook",
    desc: [
      "Simulates a realistic sequence of deliveries of a provider (for example a Stripe payment lifecycle) with rising timestamps, signed with your secret, as JSON, cURL commands or raw HTTP.",
      "ក្លែងលំដាប់នៃការបញ្ជូនជាក់ស្តែងរបស់ provider (ឧទាហរណ៍វដ្ត payment របស់ Stripe) ជាមួយ timestamp កើនឡើង ចុះហត្ថលេខាដោយសម្ងាត់របស់អ្នក ជា JSON ពាក្យបញ្ជា cURL ឬ HTTP ដើម។",
    ],
    use: [
      "Use it to replay a whole scenario against a local handler and check ordering and idempotency.",
      "ប្រើដើម្បីបញ្ជូនសេណារីយ៉ូទាំងមូលឡើងវិញទៅ handler ក្នុងម៉ាស៊ីន ហើយពិនិត្យលំដាប់ និង idempotency។",
    ],
    kind: "inspector",
    sensitive: true,
    ui: { outputLanguage: "text" },
    options: [
      {
        name: "input",
        type: "textarea",
        required: false,
        default: "",
        desc: [
          "Optional: a comma separated list of events to simulate instead of the default scenario.",
          "ជាជម្រើស៖ បញ្ជីបំបែកដោយក្បៀសនៃ event ដើម្បីក្លែង ជំនួសសេណារីយ៉ូលំនាំដើម។",
        ],
      },
      providerOpt("stripe"),
      secretOpt(),
      seedOpt,
      tsOpt,
      opt("intervalSec", "number", 5, "Seconds between consecutive events.", "វិនាទីរវាង event បន្តបន្ទាប់គ្នា។", { min: 0, max: 86400 }),
      opt(
        "count",
        "number",
        4,
        "Number of deliveries (the scenario repeats if needed, at most 50).",
        "ចំនួនការបញ្ជូន (សេណារីយ៉ូធ្វើម្តងទៀតបើចាំបាច់ អតិបរមា 50)។",
        { min: 1, max: 50 },
      ),
      urlOpt("http://localhost:3000/webhooks"),
      selectOpt("format", ["json", "curl", "raw"], "curl", ["Output format.", "ទម្រង់លទ្ធផល។"]),
      ...genericOpts,
    ],
    samples: [
      { input: "", options: { provider: "stripe", secret: "whsec_test_secret" } },
      { input: "ping, order.created", options: { provider: "generic", secret: "k", format: "json", count: 3, intervalSec: 60 } },
    ],
    limits: [
      "Nothing is sent: it only builds the deliveries. Out-of-order and duplicate delivery must be tested by sending them in a different order yourself.",
      "គ្មានអ្វីត្រូវបានផ្ញើទេ៖ វាគ្រាន់តែបង្កើតការបញ្ជូន។ ការបញ្ជូនមិនតាមលំដាប់ និងស្ទួនត្រូវសាកល្បងដោយអ្នកផ្ញើតាមលំដាប់ផ្សេង។",
    ],
    related: ["webhook-payload-generator", "webhook-retry-simulator", "webhook-replay-tool"],
    run: fromBoth(async (text, o) => {
      const p = providerOf(o, "stripe");
      const scenario: Record<Provider, string[]> = {
        github: ["ping", "push", "pull_request", "issues"],
        gitlab: ["Push Hook", "Merge Request Hook", "Issue Hook", "Pipeline Hook"],
        stripe: ["payment_intent.created", "payment_intent.succeeded", "charge.succeeded", "invoice.paid"],
        slack: ["url_verification", "message", "app_mention"],
        discord: ["message", "embed"],
        generic: ["ping", "order.created", "user.updated"],
      };
      const custom = text
        .split(/[,\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const seq = custom.length ? custom : scenario[p];
      for (const e of seq) eventFor(p, e);
      const n = o.int("count", 4, 1, 50);
      const t0 = tsFrom(o);
      const step = o.int("intervalSec", 5, 0, 86400);
      const fmt = o.choice("format", ["json", "curl", "raw"] as const, "curl");
      const items: { n: number; at: number; event: string; headers: HeaderPair[]; body: string }[] = [];
      for (let i = 0; i < n; i++) {
        const d = await buildDelivery({
          provider: p,
          event: seq[i % seq.length],
          secret: o.str("secret", "") ?? "",
          seed: `${o.str("seed", "1")}:${i}`,
          ts: t0 + i * step,
          generic: genericFrom(o),
        });
        items.push({ n: i + 1, at: t0 + i * step, event: d.event, headers: d.headers, body: d.body });
      }
      if (fmt === "json") return jsonOut({ provider: p, deliveries: items }, "webhook-simulation.json", { deliveries: n });
      const url = o.str("url", "")!;
      const blocks = items.map((it) => {
        const s = specOf(url, { provider: p, event: it.event, body: it.body, headers: it.headers, steps: [] });
        return `# ${it.n}. ${it.event} (t=${it.at})\n${fmt === "curl" ? toCurl(shown(s, true), { multiline: true, redact: true }) : toRawHttp(shown(s, true))}`;
      });
      return out(blocks.join("\n\n") + "\n", "webhook-simulation.txt", "text/plain", { deliveries: n });
    }, false),
  }),

  "webhook-signature-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើតហត្ថលេខា Webhook",
    desc: [
      "Computes the signature headers of a webhook body for GitHub (X-Hub-Signature-256), Stripe (Stripe-Signature t=,v1=), Slack (X-Slack-Signature v0=), GitLab (token) or a custom HMAC scheme, and explains each step.",
      "គណនាក្បាលហត្ថលេខានៃ body webhook សម្រាប់ GitHub (X-Hub-Signature-256), Stripe (Stripe-Signature t=,v1=), Slack (X-Slack-Signature v0=), GitLab (token) ឬគ្រោងការណ៍ HMAC ផ្ទាល់ខ្លួន ព្រមទាំងពន្យល់ជំហាននីមួយៗ។",
    ],
    use: [
      "Use it to produce the signature your receiver must accept, or to cross-check what a provider's library computes.",
      "ប្រើដើម្បីបង្កើតហត្ថលេខាដែល receiver របស់អ្នកត្រូវទទួល ឬដើម្បីប្រៀបធៀបនឹងអ្វីដែលបណ្ណាល័យរបស់ provider គណនា។",
    ],
    kind: "generator",
    sensitive: true,
    ui: { inputLanguage: "json", outputLanguage: "text" },
    options: [
      {
        name: "input",
        type: "textarea",
        required: true,
        default: "",
        desc: [
          "The exact raw body to sign (every byte counts, including a trailing newline).",
          "body ដើមពិតប្រាកដដែលត្រូវចុះហត្ថលេខា (រាល់ byte សំខាន់ រួមទាំងបន្ទាត់ថ្មីនៅចុង)។",
        ],
      },
      providerOpt("github"),
      secretOpt(),
      tsOpt,
      ...genericOpts,
    ],
    samples: [
      { input: "Hello, World!", options: { provider: "github", secret: "It's a Secret to Everybody" } },
      { input: '{"id":"evt_1","object":"event"}', options: { provider: "stripe", secret: "whsec_test_secret", timestamp: "1700000000" } },
    ],
    limits: [
      "The body is signed exactly as typed; line endings you cannot see (CRLF, trailing newline) change the signature.",
      "body ត្រូវបានចុះហត្ថលេខាដូចដែលបានវាយ៖ ចុងបន្ទាត់ដែលអ្នកមើលមិនឃើញ (CRLF, បន្ទាត់ថ្មីនៅចុង) ផ្លាស់ប្តូរហត្ថលេខា។",
    ],
    related: ["webhook-signature-validator", "webhook-hmac-validator", "webhook-secret-generator"],
    run: fromBoth(async (text, o) => {
      if (!text) fail("MISSING_INPUT", ["Enter the body to sign.", "សូមបញ្ចូល body ដែលត្រូវចុះហត្ថលេខា។"]);
      const p = providerOf(o, "github");
      const secret = o.str("secret", "") ?? "";
      if (!secret) fail("NO_SECRET", ["Enter a secret to sign with.", "សូមបញ្ចូលសម្ងាត់សម្រាប់ចុះហត្ថលេខា។"]);
      const ts = tsFrom(o);
      const s = await signHeaders(p, secret, text, ts, genericFrom(o));
      const lines = [
        `# ${p} signature`,
        "",
        ...s.headers.map((h) => `${h.name}: ${h.value}`),
        "",
        "# Steps",
        ...s.steps.map((x) => `- ${x}`),
        "",
        "# cURL fragment",
        ...s.headers.map((h) => `-H '${h.name}: ${h.value}'`),
        "",
      ];
      return out(lines.join("\n"), "webhook-signature.txt", "text/plain", { provider: p, headers: s.headers.length });
    }, false),
  }),

  "webhook-signature-validator": defineTool({
    nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ហត្ថលេខា Webhook",
    desc: [
      "Verifies a captured webhook request (raw HTTP or cURL) for GitHub, GitLab, Stripe, Slack or a custom scheme: header format, HMAC compared in constant time and the replay window, with a verdict per check.",
      "ផ្ទៀងផ្ទាត់សំណើ webhook ដែលបានចាប់យក (HTTP ដើម ឬ cURL) សម្រាប់ GitHub, GitLab, Stripe, Slack ឬគ្រោងការណ៍ផ្ទាល់ខ្លួន៖ ទម្រង់ក្បាល HMAC ប្រៀបធៀបក្នុងពេលថេរ និងផ្ទាំងបង្ហាញឡើងវិញ ជាមួយលទ្ធផលតាមការពិនិត្យនីមួយៗ។",
    ],
    use: [
      "Use it when your receiver answers 401 and you need to know whether the secret, the body bytes or the clock is wrong.",
      "ប្រើពេល receiver របស់អ្នកឆ្លើយ 401 ហើយអ្នកត្រូវដឹងថាសម្ងាត់ byte ក្នុង body ឬនាឡិកាខុស។",
    ],
    kind: "validator",
    sensitive: true,
    ui: { inputLanguage: "text", outputLanguage: "json" },
    options: [
      {
        name: "input",
        type: "textarea",
        required: true,
        default: "",
        desc: ["The captured request: a raw HTTP request or a cURL command.", "សំណើដែលបានចាប់យក៖ សំណើ HTTP ដើម ឬពាក្យបញ្ជា cURL។"],
      },
      selectOpt("provider", ["auto", ...PROVIDERS], "auto", [
        "Provider scheme; auto detects it from the headers.",
        "គ្រោងការណ៍ provider៖ auto រកឃើញពីក្បាល។",
      ]),
      secretOpt(),
      opt(
        "body",
        "textarea",
        "",
        "Optional: the exact raw body, when the pasted request body was altered by copying.",
        "ជាជម្រើស៖ body ដើមពិតប្រាកដ ពេល body នៃសំណើដែលបិទភ្ជាប់ត្រូវបានកែដោយការចម្លង។",
      ),
      opt(
        "now",
        "text",
        "",
        "Clock used for the replay window, in Unix seconds (empty uses the current time).",
        "នាឡិកាសម្រាប់ផ្ទាំងបង្ហាញឡើងវិញ គិតជា Unix seconds (ទទេប្រើពេលបច្ចុប្បន្ន)។",
      ),
      opt(
        "toleranceSec",
        "number",
        300,
        "Replay window in seconds for timestamped schemes (Stripe default 300).",
        "ផ្ទាំងបង្ហាញឡើងវិញគិតជាវិនាទី សម្រាប់គ្រោងការណ៍មាន timestamp (Stripe លំនាំដើម 300)។",
        { min: 1, max: 86400 },
      ),
      ...genericOpts,
    ],
    samples: [
      {
        input:
          "POST /hooks HTTP/1.1\nHost: example.com\nX-Hub-Signature-256: sha256=757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17\nX-GitHub-Event: ping\n\nHello, World!",
        options: { secret: "It's a Secret to Everybody" },
      },
      {
        input:
          "curl -X POST https://example.com/slack -H 'X-Slack-Request-Timestamp: 1531420618' -H 'X-Slack-Signature: v0=a2114d57b48eac39b9ad189dd8316235a7b4a8d21a10bd27519666489c69b503' --data-raw 'token=xyzz0WbapA4vBCDEFasx0q6G&team_id=T1DC2JH3J&team_domain=testteamnow&channel_id=G8PSS9T3V&channel_name=foobar&user_id=U2CERLKJA&user_name=roadrunner&command=%2Fwebhook-collect&text=&response_url=https%3A%2F%2Fhooks.slack.com%2Fcommands%2FT1DC2JH3J%2F397700885554%2F96rGlfmibIGlgcZRskXaIFfN&trigger_id=398738663015.47445629121.803a0bc887a14d10d2c447fce8b6703c'",
        options: { secret: "8f742231b10e8888abcd99yyyzzz85a5", now: "1531420700" },
      },
    ],
    limits: [
      "Pasted text can lose exact bytes (line endings, trailing newline); use the body option or the HMAC Validator diagnosis if a real signature does not match.",
      "អត្ថបទដែលបិទភ្ជាប់អាចបាត់ byte ពិតប្រាកដ (ចុងបន្ទាត់ បន្ទាត់ថ្មីនៅចុង)៖ ប្រើជម្រើស body ឬការវិភាគ HMAC Validator បើហត្ថលេខាពិតមិនត្រូវគ្នា។",
    ],
    related: ["webhook-hmac-validator", "webhook-signature-generator", "webhook-receiver"],
    run: fromBoth(async (text, o) => {
      const c = parseCapture(text);
      const body = o.str("body", "") || c.body;
      const choice = o.str("provider", "auto")!;
      const p = choice === "auto" ? detectProvider(c.headers) : (choice as Provider);
      const nowRaw = (o.str("now", "") ?? "").trim();
      const v = await verifyDelivery({
        provider: p,
        headers: c.headers,
        body,
        secret: o.str("secret", "") ?? "",
        now: nowRaw ? Number(nowRaw) : Math.floor(Date.now() / 1000),
        toleranceSec: o.int("toleranceSec", 300, 1, 86400),
        generic: genericFrom(o),
      });
      return jsonOut(
        {
          provider: p,
          valid: v.valid,
          bodyBytes: new TextEncoder().encode(body).length,
          checks: v.checks,
          advice: v.valid
            ? "Accept the event, then answer 2xx."
            : "Reject with 401 (bad signature) or 400 (stale timestamp). Do not process the payload.",
        },
        "webhook-signature-check.json",
        { valid: v.valid },
      );
    }, false),
  }),

  "webhook-hmac-validator": defineTool({
    nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ HMAC Webhook",
    desc: [
      "Checks an HMAC signature of any algorithm (SHA-1, 256, 384, 512) and encoding (hex, Base64, Base64URL) in constant time, and when it fails tries the usual mistakes: trailing newline, CRLF, re-serialized JSON, whsec_ or hex-decoded keys.",
      "ពិនិត្យហត្ថលេខា HMAC នៃក្បួនណាមួយ (SHA-1, 256, 384, 512) និងការអ៊ិនកូដ (hex, Base64, Base64URL) ក្នុងពេលថេរ ហើយពេលបរាជ័យសាកល្បងកំហុសទូទៅ៖ បន្ទាត់ថ្មីនៅចុង CRLF JSON ដែល serialize ឡើងវិញ សោ whsec_ ឬ hex។",
    ],
    use: ["Use it to find out why a signature from a vendor does not match yours.", "ប្រើដើម្បីរកមូលហេតុដែលហត្ថលេខាពីអ្នកលក់មិនត្រូវនឹងរបស់អ្នក។"],
    kind: "validator",
    sensitive: true,
    ui: { inputLanguage: "text", outputLanguage: "json" },
    options: [
      {
        name: "input",
        type: "textarea",
        required: true,
        default: "",
        desc: ["The raw body that was signed.", "body ដើមដែលត្រូវបានចុះហត្ថលេខា។"],
      },
      secretOpt(),
      opt("signature", "text", "", "The signature received (with or without its prefix).", "ហត្ថលេខាដែលទទួលបាន (មាន ឬគ្មានបុព្វបទ)។"),
      selectOpt("alg", HMAC_ALGS, "sha256", ["Hash algorithm.", "ក្បួន hash។"]),
      selectOpt("encoding", ["hex", "base64", "base64url"], "hex", ["How the signature is encoded.", "របៀបអ៊ិនកូដហត្ថលេខា។"]),
      opt(
        "prefix",
        "text",
        "sha256=",
        "Prefix before the signature to ignore, for example sha256=.",
        "បុព្វបទមុនហត្ថលេខាដែលត្រូវមិនអើពើ ឧទាហរណ៍ sha256=។",
      ),
    ],
    samples: [
      {
        input: "Hello, World!",
        options: {
          secret: "It's a Secret to Everybody",
          signature: "sha256=757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17",
        },
      },
      {
        input: "Hello, World!\n",
        options: {
          secret: "It's a Secret to Everybody",
          signature: "757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17",
          prefix: "",
        },
      },
    ],
    limits: [
      "Diagnosis tries a fixed list of common mistakes; a wrong secret is reported as no match.",
      "ការវិភាគសាកល្បងបញ្ជីកំហុសទូទៅថេរ៖ សម្ងាត់ខុសត្រូវបានរាយការណ៍ថាមិនត្រូវគ្នា។",
    ],
    related: ["webhook-signature-validator", "webhook-signature-generator"],
    run: fromBoth(async (text, o) => {
      const secret = o.str("secret", "") ?? "";
      const signature = (o.str("signature", "") ?? "").trim();
      if (!secret || !signature) fail("MISSING_FIELDS", ["Enter both the secret and the signature.", "សូមបញ្ចូលទាំងសម្ងាត់ និងហត្ថលេខា។"]);
      const alg = o.choice("alg", HMAC_ALGS, "sha256") as HmacAlg;
      const encoding = o.choice("encoding", ["hex", "base64", "base64url"] as const, "hex");
      const prefix = o.str("prefix", "") ?? "";
      const direct = await diagnoseHmac({ alg, secret, body: text, expected: signature, encoding, prefix });
      const valid = direct.matched === "secret as typed; body as given";
      return jsonOut(
        {
          valid,
          algorithm: `HMAC-${alg.toUpperCase()}`,
          encoding,
          comparison: "constant time",
          bodyBytes: new TextEncoder().encode(text).length,
          matchedVariant: direct.matched,
          diagnosis: valid
            ? "The signature is valid for the body exactly as given."
            : direct.matched
              ? `The signature matches only when using: ${direct.matched}. Fix your receiver to use those exact bytes/key.`
              : `No variant matched (${direct.tried.length} tried): the secret is probably wrong, or the signature uses another algorithm or message format.`,
          tried: direct.tried,
        },
        "webhook-hmac-check.json",
        { valid },
      );
    }, false),
  }),
};

export { rng };
export const WEBHOOK_TOOLS: ApiToolMap = {
  ...WEBHOOK_SEND_TOOLS,
  ...WEBHOOK_TESTER_TOOLS,
  ...WEBHOOK_GEN_TOOLS,
  ...WEBHOOK_INSPECTOR_TOOLS,
};
