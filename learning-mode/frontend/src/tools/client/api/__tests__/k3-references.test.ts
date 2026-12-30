import { expect, it } from "vitest";
import { API_ENGINES } from "..";
import { TextOut } from "../../shared/report";

// Terms and cross-checks from the protocols and formats themselves.
const cases = [
  ["rest-api-reference", "uniform interface", /resource/i],
  ["http-methods-reference", "OPTIONS", /safe.*yes|yes.*yes/i],
  ["http-status-codes-reference", "Not Modified", /304/],
  ["http-headers-reference", "Content-Type", /application\/json/],
  ["http-content-types-reference", "form-urlencoded", /application\/x-www-form-urlencoded/],
  ["http-authentication-reference", "Basic", /7617/],
  ["http-caching-reference", "no-store", /stor/i],
  ["http-cookies-reference", "HttpOnly", /document\.cookie/i],
  ["http-1-1-reference", "chunked", /transfer-encoding/i],
  ["http-2-reference", "HPACK", /compress/i],
  ["http-3-reference", "QUIC", /UDP/i],
  ["curl-command-reference", "--head", /HEAD/],
  ["openapi-reference", "operationId", /unique/i],
  ["swagger-reference", "definitions", /schema/i],
  ["json-schema-reference", "required", /propert/i],
  ["rest-api-crud-reference", "create", /POST/],
  ["api-pagination-reference", "offset", /limit/i],
  ["api-filtering-and-sorting-reference", "sort", /order/i],
  ["api-versioning-reference", "media type", /Accept/],
  ["api-error-handling-reference", "problem+json", /9457/],
  ["api-authentication-reference", "PKCE", /code/i],
  ["api-authorization-reference", "RBAC", /role/i],
  ["api-idempotency-reference", "PUT", /idempotent/i],
  ["api-rate-limiting-reference", "429", /retry-after/i],
  ["api-gateway-reference", "routing", /upstream|service/i],
  ["api-security-reference", "TLS", /HTTPS|encrypt/i],
  ["api-cors-reference", "preflight", /OPTIONS/],
  ["api-testing-reference", "contract", /schema|consumer/i],
  ["api-performance-reference", "p95", /percentile|95%/i],
  ["api-monitoring-reference", "latency", /traffic|duration|time/i],
  ["api-contract-testing-reference", "consumer", /provider/i],
  ["graphql-reference", "mutation", /query|write|chang/i],
  ["webhook-reference", "backoff", /retries|retry|delivery/i],
  ["websocket-reference", "upgrade", /101/],
  ["server-sent-events-reference", "text/event-stream", /UTF-8/i],
  ["grpc-reference", "streaming", /client|server/i],
  ["protocol-buffers-reference", "repeated", /field/i],
  ["mqtt-reference", "QoS", /at least once/i],
  ["rest-vs-graphql", "over-fetch", /field/i],
  ["rest-vs-soap", "envelope", /XML/],
  ["rest-vs-grpc", "Protocol Buffers", /binary/i],
  ["websocket-vs-server-sent-events", "full-duplex", /server to client only/i],
  ["owasp-api-security-reference", "API1:2023", /object level authori[sz]ation/i],
  ["api-development-best-practices", "pagination", /limit|cursor/i],
] as const;

it.each(cases)("%s renders a known fact for %s", async (slug, query, fact) => {
  const result = (await API_ENGINES[slug]({ text: "", options: { query, locale: "en" } })) as TextOut;
  expect(result.meta.matches).toBeGreaterThan(0);
  const entries = result.text.split("\n").slice(1).join("\n");
  expect(entries.toLowerCase()).toContain(query.toLowerCase());
  expect(entries).toMatch(fact);
});
