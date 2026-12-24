/* Database ID tools, part 6: Redis counters and stream ids. Keys and fields are written as redis-cli quoted arguments, never inside scripts. */
import { env } from "../core/env";
import { fail } from "../core/errors";
import { iso } from "../core/ids/common";
import { defineTool, out, countOpt, type IdOption, type IdTool, type Pair } from "../core/spec";
import { lineList, summary, type Row } from "./barcode-common";
import { choiceOpt, intOpt } from "./database-sql";

// ------------------------------------------------------------------------------------------------- Redis quoting
/** redis-cli double-quoted string: backslash, quote and control bytes are escaped, so no input can end the argument. */
export function redisQuote(s: string): string {
  let r = '"';
  for (const ch of s) {
    const c = ch.codePointAt(0) as number;
    if (ch === "\\" || ch === '"') r += `\\${ch}`;
    else if (ch === "\n") r += "\\n";
    else if (ch === "\r") r += "\\r";
    else if (ch === "\t") r += "\\t";
    else if (c < 0x20 || c === 0x7f) r += `\\x${c.toString(16).padStart(2, "0")}`;
    else r += ch;
  }
  return `${r}"`;
}

const U64 = (1n << 64n) - 1n;
export interface StreamId {
  kind: "auto" | "auto-seq" | "explicit" | "min" | "max";
  ms: bigint | null;
  seq: bigint | null;
  exclusive: boolean;
}
export type StreamContext = "xadd" | "range";

/** Parses a Redis stream id: `*`, `<ms>-*`, `<ms>-<seq>` and `<ms>` for XADD; also `-`, `+` and a leading `(` for range commands. Null when malformed. */
export function parseStreamId(raw: string, ctx: StreamContext): StreamId | "out-of-range" | "zero-id" | null {
  let s = raw.trim();
  if (ctx === "xadd") {
    if (s === "*") return { kind: "auto", ms: null, seq: null, exclusive: false };
  } else {
    if (s === "-") return { kind: "min", ms: null, seq: null, exclusive: false };
    if (s === "+") return { kind: "max", ms: null, seq: null, exclusive: false };
  }
  let exclusive = false;
  if (ctx === "range" && s.startsWith("(")) {
    exclusive = true;
    s = s.slice(1);
  }
  const m = /^([0-9]{1,20})(?:-([0-9]{1,20}|\*))?$/.exec(s);
  if (!m) return null;
  const ms = BigInt(m[1]);
  if (ms > U64) return "out-of-range";
  if (m[2] === "*") return ctx === "xadd" ? { kind: "auto-seq", ms, seq: null, exclusive } : null;
  const seq = m[2] === undefined ? 0n : BigInt(m[2]);
  if (seq > U64) return "out-of-range";
  if (ctx === "xadd" && ms === 0n && seq === 0n) return "zero-id";
  return { kind: "explicit", ms, seq, exclusive };
}

const NAME_DESC: Pair = [
  "Redis key name (written as a quoted redis-cli argument).",
  "ឈ្មោះ key របស់ Redis (សរសេរជា argument redis-cli ដែលមានសញ្ញាសម្រង់)។",
];
const keyOpt = (def: string): IdOption => ({ name: "key", type: "text", default: def, required: true, desc: NAME_DESC });

export const redisTools: Record<string, IdTool> = {
  "redis-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់ Redis",
    overview: [
      "Writes redis-cli commands for counter based ids: INCR, INCRBY blocks and a Lua script that returns a padded, prefixed id atomically.",
      "សរសេរពាក្យបញ្ជា redis-cli សម្រាប់លេខសម្គាល់ផ្អែកលើកម្មវិធីរាប់៖ INCR, ប្លុក INCRBY និងស្គ្រីប Lua ដែលត្រឡប់លេខសម្គាល់មានបុព្វបទ និងបំពេញដោយអាតូមិក។",
    ],
    use: [
      "you want a cheap shared counter for order numbers or batch ids and already run Redis.",
      "អ្នកចង់បានកម្មវិធីរាប់ចែករំលែកតម្លៃថោកសម្រាប់លេខបញ្ជាទិញ ឬលេខ batch ហើយកំពុងប្រើ Redis រួចហើយ។",
    ],
    limit: [
      "A Redis counter is only as durable as your persistence and replication: after a failover or restore from an old snapshot a number can be handed out twice. Key names are written as quoted arguments, never inside the Lua script.",
      "កម្មវិធីរាប់ Redis គ្រាន់តែស្ថិតស្ថេរតាមការរក្សាទុក និងការចម្លងរបស់អ្នក៖ បន្ទាប់ពី failover ឬស្ដារពី snapshot ចាស់ លេខអាចត្រូវបានចេញពីរដង។ ឈ្មោះ key ត្រូវបានសរសេរជា argument ដែលមានសញ្ញាសម្រង់ មិនដែលនៅក្នុងស្គ្រីប Lua ទេ។",
    ],
    options: [
      keyOpt("id:orders"),
      choiceOpt("style", ["incr", "block", "lua-padded"], "incr", [
        "Plain INCR, a block reserved with INCRBY or a Lua script with prefix and padding.",
        "INCR ធម្មតា ប្លុកដែលបម្រុងទុកដោយ INCRBY ឬស្គ្រីប Lua ជាមួយបុព្វបទ និងការបំពេញ។",
      ]),
      { name: "startAt", type: "number", default: 1, min: 0, max: Number.MAX_SAFE_INTEGER },
      intOpt(
        "blockSize",
        100,
        ["Ids reserved per INCRBY call (block style).", "ចំនួនលេខសម្គាល់ដែលបម្រុងទុកក្នុងមួយការហៅ INCRBY (ស្ទីលប្លុក)។"],
        1,
        1_000_000,
      ),
      { name: "prefix", type: "text", default: "INV-", desc: ["Text before the number (Lua style).", "អត្ថបទមុនលេខ (ស្ទីល Lua)។"] },
      { name: "padding", type: "number", default: 8, min: 1, max: 20 },
    ],
    samples: [
      { key: "id:orders", style: "incr", startAt: 1000 },
      { key: "id:invoices", style: "lua-padded", prefix: "INV-", padding: 8 },
    ],
    related: ["redis-stream-id-generator", "database-sequence-generator", "snowflake-id-generator"],
    refs: ["redis"],
    run: (o) => {
      const key = redisQuote(o.str("key", "id:orders", false, null, 512) ?? "id:orders");
      const style = o.choice("style", ["incr", "block", "lua-padded"] as const, "incr");
      const start = o.int("startAt", 1, 0, Number.MAX_SAFE_INTEGER);
      const init = `SET ${key} ${start - 1} NX`;
      const block = o.int("blockSize", 100, 1, 1_000_000);
      const lines = {
        incr: [init, `INCR ${key}`, `GET ${key}`],
        block: [init, `INCRBY ${key} ${block}`],
        "lua-padded": [
          init,
          `EVAL "local n = redis.call('INCR', KEYS[1]); return ARGV[1] .. string.format('%0' .. ARGV[2] .. 'd', n)" 1 ${key} ${redisQuote(o.str("prefix", "INV-", false, null, 128) ?? "")} ${o.int("padding", 8, 1, 20)}`,
        ],
      }[style];
      const explain = {
        incr: `SET ... NX starts the counter only when the key does not exist, so the first INCR returns ${start}; every INCR is atomic.`,
        block: `INCRBY returns the last id of a block of ${block}: the caller owns last-${block - 1} to last and can hand them out locally.`,
        "lua-padded":
          "The Lua script runs atomically; the key goes in KEYS and the prefix and padding in ARGV, never into the script text.",
      }[style];
      return out(lines.join("\n"), "redis-id.txt", { style, explain });
    },
  }),
  "redis-stream-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត Stream ID របស់ Redis",
    overview: [
      "Simulates Redis stream entry ids (<milliseconds>-<sequence>) with XADD commands, and validates explicit ids for XADD and for range commands such as XRANGE.",
      "ត្រាប់តាមលេខសម្គាល់ធាតុ stream របស់ Redis (<មីលីវិនាទី>-<លំដាប់>) ជាមួយពាក្យបញ្ជា XADD ហើយផ្ទៀងផ្ទាត់លេខសម្គាល់ច្បាស់លាស់សម្រាប់ XADD និងពាក្យបញ្ជាជួរដូចជា XRANGE។",
    ],
    use: [
      "you test stream consumers, plan explicit ids or check ids copied from logs.",
      "អ្នកសាកល្បង consumer របស់ stream គ្រោងលេខសម្គាល់ច្បាស់លាស់ ឬពិនិត្យលេខសម្គាល់ដែលចម្លងពីកំណត់ហេតុ។",
    ],
    limit: [
      "With * the server picks the real ids from its own clock; the ids shown here are a simulation with your clock. XADD needs an id greater than the last one in the stream and greater than 0-0.",
      "ពេលប្រើ * ម៉ាស៊ីនមេជ្រើសលេខសម្គាល់ពិតពីនាឡិការបស់វា លេខសម្គាល់ដែលបង្ហាញនៅទីនេះជាការត្រាប់តាមដោយនាឡិការបស់អ្នក។ XADD ត្រូវការលេខសម្គាល់ធំជាងលេខចុងក្រោយក្នុង stream និងធំជាង 0-0។",
    ],
    input: true,
    options: [
      choiceOpt("mode", ["generate", "validate"], "generate", [
        "Simulate ids or validate pasted ids.",
        "ត្រាប់តាមលេខសម្គាល់ ឬផ្ទៀងផ្ទាត់លេខសម្គាល់ដែលបានបិទភ្ជាប់។",
      ]),
      { name: "input", type: "textarea", required: false },
      keyOpt("mystream"),
      countOpt(3),
      { name: "timestamp", type: "number", min: 0, max: Number.MAX_SAFE_INTEGER },
      {
        name: "fields",
        type: "text",
        default: "sensor=1234",
        desc: ["Entry fields as name=value pairs separated by commas.", "វាលធាតុជាគូ name=value ខណ្ឌដោយក្បៀស។"],
      },
      choiceOpt("context", ["xadd", "range"], "xadd", [
        "Which command the pasted ids are for (range allows -, + and a leading parenthesis).",
        "ពាក្យបញ្ជាដែលលេខសម្គាល់ដែលបានបិទភ្ជាប់សម្រាប់ (range អនុញ្ញាត -, + និងវង់ក្រចកនាំមុខ)។",
      ]),
      choiceOpt("format", ["commands", "ids"], "commands", ["Output XADD commands or only the ids.", "លទ្ធផលជាពាក្យបញ្ជា XADD ឬតែលេខសម្គាល់។"]),
    ],
    samples: [
      { mode: "generate", key: "mystream", count: 3, timestamp: 1645557742000, fields: "sensor=1234,temp=21.5" },
      { mode: "validate", input: "1645557742000-0\n1645557742000-*\n0-0\n18446744073709551616-0\n*\nabc", context: "xadd" },
    ],
    related: ["redis-id-generator", "time-sortable-id-generator", "snowflake-id-generator"],
    refs: ["redis"],
    volatile: true,
    run: (o, text) => {
      if (o.choice("mode", ["generate", "validate"] as const, "generate") === "validate") {
        const ctx = o.choice("context", ["xadd", "range"] as const, "xadd");
        let prev: StreamId | null = null;
        let increasing = true;
        const rows = lineList(text).map((line): Row => {
          if (line.length > 64) return { input: `${line.slice(0, 64)}...`, status: "invalid-format" };
          const p = parseStreamId(line, ctx);
          if (p === null) return { input: line, status: "invalid-format" };
          if (p === "out-of-range" || p === "zero-id") return { input: line, status: p };
          if (p.kind === "explicit") {
            if (prev && (p.ms as bigint) * (1n << 64n) + (p.seq as bigint) <= (prev.ms as bigint) * (1n << 64n) + (prev.seq as bigint))
              increasing = false;
            prev = p;
          }
          return {
            input: line,
            status: "ok",
            kind: p.kind,
            ms: p.ms === null ? null : String(p.ms),
            seq: p.seq === null ? null : String(p.seq),
            time: p.ms === null ? null : iso(p.ms <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(p.ms) : Infinity),
          };
        });
        return summary("Redis stream id", "validate", rows, { context: ctx, explicitIdsStrictlyIncreasing: increasing });
      }
      const key = redisQuote(o.str("key", "mystream", false, null, 512) ?? "mystream");
      const ms = o.int("timestamp", null, 0, Number.MAX_SAFE_INTEGER) ?? env.now();
      const pairs = (o.str("fields", "sensor=1234", false, null, 2000) ?? "sensor=1234")
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p) => {
          const at = p.indexOf("=");
          if (at < 1) fail("invalidPattern");
          return `${redisQuote(p.slice(0, at))} ${redisQuote(p.slice(at + 1))}`;
        });
      if (pairs.length === 0) fail("invalidPattern");
      const n = o.int("count", 1, 1, 10_000);
      const ids = Array.from({ length: n }, (_, i) => `${ms}-${i}`);
      const body =
        o.choice("format", ["commands", "ids"] as const, "commands") === "ids"
          ? ids.join("\n")
          : [`XADD ${key} * ${pairs.join(" ")}`, ...ids.map((id) => `XADD ${key} ${id} ${pairs.join(" ")}`)].join("\n");
      return out(body, "redis-stream.txt", { count: n, firstId: ids[0], lastId: ids[n - 1], createdAt: iso(ms) });
    },
  }),
};
