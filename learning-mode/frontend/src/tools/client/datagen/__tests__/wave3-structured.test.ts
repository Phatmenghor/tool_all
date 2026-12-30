import Ajv from "ajv";
import { expect, it } from "vitest";
import { parse as parseYaml } from "yaml";
import { DG_ENGINES } from "..";
import { TextOut } from "../../shared/report";

async function run(slug: string, options: Record<string, unknown> = {}, input = "") {
  const result = await DG_ENGINES[slug]({ options: { count: 3, seed: slug, format: "json", ...options }, text: input });
  expect(result).toBeInstanceOf(TextOut);
  return (result as TextOut).text;
}
const json = async (slug: string, options: Record<string, unknown> = {}, input = "") => JSON.parse(await run(slug, options, input));
const fixed = (value: string | number) => (typeof value === "number" ? `int(${value};${value})` : `constant(${value})`);
const projection: [string, Record<string, string | number>, Record<string, unknown>, Record<string, unknown>?][] = [
  ["api-error-response-generator", { status: 404 }, { status: 404, title: "Not Found", type: "https://example.test/problems/not-found" }],
  [
    "api-header-test-data-generator",
    { host: "unit.example", userAgent: "Fixture/2", ip: "192.0.2.39" },
    {
      Host: "unit.example",
      "User-Agent": "Fixture/2",
      "X-Forwarded-For": "192.0.2.39",
      "Accept-Language": "km-KH,km;q=0.9,en;q=0.8",
    },
    { locale: "kh" },
  ],
  [
    "api-request-data-generator",
    { method: "GET", host: "unit.example", path: "/ok" },
    { method: "GET", url: "https://unit.example/ok", body: null },
  ],
  ["api-response-data-generator", { status: 200 }, { status: 200, headers: { "Content-Type": "application/json" } }],
  ["http-status-code-generator", { status: 503 }, { status: 503, reason: "Service Unavailable", class: "5xx" }],
  [
    "http-request-test-data-generator",
    { method: "DELETE", host: "http.example", path: "/demo" },
    { method: "DELETE", url: "https://http.example/demo", body: null },
  ],
  [
    "invoice-data-generator",
    { issued: "2024-02-01", customer: "Sample Store" },
    { issued: "2024-02-01", due: "2024-03-02", customer: "Sample Store" },
  ],
  [
    "purchase-order-generator",
    { orderDate: "2024-02-20", supplier: "Fixture Supply" },
    { orderDate: "2024-02-20", expectedDelivery: "2024-03-05", supplier: "Fixture Supply" },
  ],
  [
    "receipt-data-generator",
    { store: "Demo Store", cashier: "Demo Person", date: "2024-03-05" },
    { store: "Demo Store", cashier: "Demo Person", date: "2024-03-05" },
  ],
  [
    "coupon-code-generator",
    { code: "DEMO", discount: 18, validUntil: "2026-09-01" },
    { code: "DEMO", discountPercent: 18, validUntil: "2026-09-01" },
  ],
  [
    "movie-trailer-test-url-generator",
    { title: "Fixture Film", trailer: "https://media.example/a/file.jpg" },
    { title: "Fixture Film", trailerUrl: "https://media.example/a/trailer.mp4" },
  ],
  [
    "kafka-message-generator",
    { key: "test-key", user: "demo", action: "updated" },
    {
      key: "test-key",
      topic: "fixture-events",
      value: { user: "demo", action: "updated", version: 1 },
    },
    { topic: "fixture-events" },
  ],
  [
    "rabbitmq-message-generator",
    { id: "id1", user: "unit", event: "order.paid" },
    {
      routingKey: "order.paid",
      properties: { messageId: "id1", deliveryMode: 2 },
      body: { user: "unit", event: "order.paid" },
    },
  ],
  [
    "webhook-event-generator",
    { id: "01234567-1234-4321-9876-ffff00000001", type: "order.paid", created: "2025-12-02T00:00:00Z" },
    {
      id: "evt_0123456712344321",
      type: "order.paid",
      created: "2025-12-02T00:00:00Z",
      livemode: false,
    },
  ],
  [
    "event-driven-test-data-generator",
    { eventId: "evt-test1", aggregate: "Payment", type: "Updated" },
    {
      eventId: "evt-test1",
      aggregateType: "Payment",
      type: "PaymentUpdated",
    },
  ],
  [
    "dns-record-test-data-generator",
    { name: "api.unit.example" },
    {
      name: "api.unit.example",
      type: expect.stringMatching(/^(A|AAAA|CNAME|MX|TXT|NS)$/),
      ttl: expect.any(Number),
    },
  ],
  ["financial-reporting-dataset-generator", { department: "Engineering" }, { department: "Engineering", currency: "USD" }],
  ["currency-amount-generator", { currency: "JPY" }, { currency: "JPY", formatted: expect.stringMatching(/^[\d,]+ JPY$/) }],
  [
    "exchange-rate-test-data-generator",
    { base: "EUR", quote: "JPY" },
    { pair: "EUR/JPY", rate: expect.any(Number), inverse: expect.any(Number) },
  ],
  ["hierarchical-data-generator", { name: "Operator" }, { name: "Operator", level: expect.any(Number) }],
  [
    "random-schedule-generator",
    { person: "Test Person", location: "Test City" },
    { person: "Test Person", location: "Test City", start: expect.stringMatching(/^\d\d:00$/) },
  ],
  ["movie-duration-generator", { runtime: 126, title: "Fixture Feature" }, { title: "Fixture Feature" }],
  [
    "mqtt-message-generator",
    { device: "bedroom" },
    { topic: expect.stringMatching(/^sensors\/bedroom\/(temperature|humidity|battery)$/), qos: expect.any(Number) },
  ],
];
for (const [slug, fields, expected, options] of projection) {
  it(`[${slug}] projects fixed input fields into the expected output`, async () => {
    const rows = await json(slug, {
      fields: Object.entries(fields)
        .map(([key, value]) => `${key}:${fixed(value)}`)
        .join(","),
      ...options,
    });
    expect(rows).toHaveLength(3);
    for (const row of rows) expect(row).toMatchObject(expected);
  });
}

it("[websocket-message-generator] serializes the fields and frame time into the payload", async () => {
  const anchor = "2026-03-01T00:00:00Z";
  const rows = await json("websocket-message-generator", { fields: "type:constant(ping),user:constant(demo),room:constant(unit)", anchor });
  expect(rows).toHaveLength(3);
  for (const [i, row] of rows.entries()) {
    expect(row.opcode).toBe("ping");
    expect(JSON.parse(row.data)).toEqual({ type: "ping", user: "demo", room: "unit", ts: Date.parse(anchor) + i * 1000 });
  }
});

it("[http-response-test-data-generator] emits HTTP dates, accurate byte lengths and a bodyless 204", async () => {
  const [response] = await json("http-response-test-data-generator", { fields: "status:int(404;404)", anchor: "2026-03-01T00:00:00Z" });
  expect(response).toMatchObject({
    status: 404,
    reason: "Not Found",
    body: { error: "Not Found" },
    headers: { Date: "Sun, 01 Mar 2026 00:00:00 GMT", "Content-Length": Buffer.byteLength('{"error":"Not Found"}') },
  });
  const [empty] = await json("http-response-test-data-generator", { fields: "status:int(204;204)" });
  expect(empty.body).toBeNull();
  expect(empty.headers).not.toHaveProperty("Content-Length");
});
it("[unix-timestamp-generator] converts fixed epoch seconds across midnight", async () => {
  expect(await json("unix-timestamp-generator", { fields: "timestamp:seq(-1;1)" })).toEqual([
    { unix: -1, iso: "1969-12-31T23:59:59Z" },
    { unix: 0, iso: "1970-01-01T00:00:00Z" },
    { unix: 1, iso: "1970-01-01T00:00:01Z" },
  ]);
});
it("[business-day-generator] skips the weekend and reports weekdays", async () => {
  expect(await json("business-day-generator", { from: "2026-01-02", to: "2026-01-02", addDays: 2, count: 1 })).toEqual([
    { start: "2026-01-02", weekday: "Friday", businessDaysAdded: 2, result: "2026-01-06", resultWeekday: "Tuesday" },
  ]);
});
it("[date-range-generator] spans leap day with one-day duration", async () => {
  expect(await json("date-range-generator", { from: "2024-02-28", to: "2024-02-28", maxDays: 1, count: 1 })).toEqual([
    { start: "2024-02-28", end: "2024-02-29", days: 1 },
  ]);
});
it("[time-range-generator] computes elapsed minutes from the displayed times", async () => {
  const minute = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
  const rows = await json("time-range-generator", { count: 7, maxMinutes: 5 });
  expect(rows).toHaveLength(7);
  for (const { start, end, minutes } of rows) {
    expect(minute(end) - minute(start)).toBe(5);
    expect(minutes).toBe(5);
  }
});
it("[subnet-test-data-generator] emits network, broadcast and usable-host counts", async () => {
  const ip = (x: string) => x.split(".").reduce((sum, octet) => sum * 256 + Number(octet), 0);
  for (const row of await json("subnet-test-data-generator", { count: 13 })) {
    const [network, prefix] = row.cidr.split("/");
    const size = 2 ** (32 - Number(prefix));
    expect(network).toBe(row.network);
    expect(ip(network) % size).toBe(0);
    expect(ip(row.netmask)).toBe(2 ** 32 - size);
    expect(ip(row.broadcast) - ip(network)).toBe(size - 1);
    expect(ip(row.firstHost)).toBe(ip(network) + 1);
    expect(ip(row.lastHost)).toBe(ip(row.broadcast) - 1);
    expect(row.usableHosts).toBe(size - 2);
  }
});
it("[json-schema-data-generator] Ajv validates every record against an input schema", async () => {
  const schema = {
    type: "object",
    required: ["code", "count"],
    properties: { code: { type: "string", pattern: "^K[0-9]{3}$" }, count: { type: "integer", minimum: 4, maximum: 4 } },
    additionalProperties: false,
  };
  const validate = new Ajv().compile(schema);
  const rows = await json("json-schema-data-generator", { count: 8 }, JSON.stringify(schema));
  expect(rows).toHaveLength(8);
  for (const row of rows) expect(validate(row), JSON.stringify(validate.errors)).toBe(true);
});
it("[yaml-data-generator] preserves YAML scalar types and quotes mapping keys", async () => {
  const output = await run("yaml-data-generator", {
    count: 1,
    format: "yaml",
    fields: "hi # tag:constant(1e3),question?:constant(hello # world)",
  });
  expect(parseYaml(output)).toEqual([{ "hi # tag": "1e3", "question?": "hello # world" }]);
});
it("[custom-dataset-builder] includes each valid named column as an own JSON field", async () => {
  const [row] = await json("custom-dataset-builder", { fields: "__proto__:constant(column),constructor:constant(ordinary)" });
  expect(Object.keys(row)).toEqual(["__proto__", "constructor"]);
  expect(row.__proto__).toBe("column");
});

const rowsInput = '[{"id":"a","quantity":2},{"id":"a","quantity":8},{"id":"b","quantity":null}]';
it("[dataset-preview-tool] returns precisely the first two rows", async () => {
  expect(await json("dataset-preview-tool", { rows: 2 }, rowsInput)).toEqual([
    { id: "a", quantity: 2 },
    { id: "a", quantity: 8 },
  ]);
});
it("[dataset-validator] identifies the duplicate key and missing quantity", async () => {
  expect(await json("dataset-validator", { rules: "id unique\nquantity required" }, rowsInput)).toEqual([
    { column: "id", rule: "unique", status: "fail", issues: 1, details: 'row 2: duplicate "a"' },
    { column: "quantity", rule: "required", status: "fail", issues: 1, details: "row 3: empty" },
  ]);
});
it("[dataset-statistics-analyzer] computes count and mean from mandatory numeric values", async () => {
  expect(await json("dataset-statistics-analyzer", {}, '[{"qty":4},{"qty":8},{"qty":null},{"qty":12}]')).toEqual([
    { column: "qty", count: 4, empty: 1, distinct: 3, numeric: true, min: 4, max: 12, mean: 8, mostCommon: "4 (1)" },
  ]);
});
it("[dataset-duplicate-checker] identifies rows 1 and 2 by the chosen key", async () => {
  expect(await json("dataset-duplicate-checker", { keys: "id" }, rowsInput)).toEqual([{ key: '["a"]', rows: "1,2", count: 2 }]);
});
it("[dataset-shuffler] retains every complete input record", async () => {
  const expected = [
    { a: 1, b: "a" },
    { a: 2, b: "b" },
    { a: 3, b: "c" },
    { a: 4, b: "d" },
  ];
  const output = await json("dataset-shuffler", {}, JSON.stringify(expected));
  expect(output.sort((a: { a: number }, b: { a: number }) => a.a - b.a)).toEqual(expected);
});
it("[dataset-merger] joins by ID and retains unmatched left rows", async () => {
  const input = '[{"id":"x","name":"X"},{"id":"y","name":"Y"}]\n---\n[{"id":"y","city":"Oslo"}]';
  expect(await json("dataset-merger", { mode: "join", key: "id" }, input)).toEqual([
    { id: "x", name: "X" },
    { id: "y", name: "Y", city: "Oslo" },
  ]);
});
it("[dataset-importer] preserves zero-padded identifiers while converting typed values", async () => {
  expect(await json("dataset-importer", { detectTypes: true }, "id,qty,enabled,blank\n007,12,false,\n")).toEqual([
    { id: "007", qty: 12, enabled: false, blank: null },
  ]);
});
it("[dataset-exporter] escapes a comma and quotation marks in CSV", async () => {
  expect(await run("dataset-exporter", { format: "csv" }, '[{"id":4,"text":"hello, \\"world\\""}]')).toBe(
    'id,text\n4,"hello, ""world"""\n',
  );
});
it("[conditional-data-generator] adds a value only to matching rows", async () => {
  expect(await json("conditional-data-generator", { fields: "score:seq(3;2)" }, "when score >= 5 set passed = yes")).toEqual([
    { score: 3 },
    { score: 5, passed: "yes" },
    { score: 7, passed: "yes" },
  ]);
});
it("[custom-data-template-generator] expands ordered placeholders exactly", async () => {
  expect(await run("custom-data-template-generator", {}, "Item {n} {constant(ready)}")).toBe("Item 1 ready\nItem 2 ready\nItem 3 ready\n");
});
it("[sequential-data-generator] adds padded codes with a descending step", async () => {
  expect(await json("sequential-data-generator", { start: 15, step: -2, pad: 3, prefix: "T-" })).toEqual(["T-015", "T-013", "T-011"]);
});
it("[missing-field-generator] removes all non-ID columns with a 100% rate", async () => {
  expect(await json("missing-field-generator", { missingPercent: 100, fields: "id:seq(2;3),value:constant(yes)" })).toEqual([
    { id: 2 },
    { id: 5 },
    { id: 8 },
  ]);
});
it("[null-value-generator] preserves ID and serializes actual nulls", async () => {
  expect(await json("null-value-generator", { nullPercent: 100, fields: "id:seq(8;3),value:constant(yes)" })).toEqual([
    { id: 8, value: null },
    { id: 11, value: null },
    { id: 14, value: null },
  ]);
});
