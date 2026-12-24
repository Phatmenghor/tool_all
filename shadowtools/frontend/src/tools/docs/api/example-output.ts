/* Runs one documented sample of an API tool and serialises the result exactly as the docs show it.
 * Uses a deterministic clock + PRNG ONLY during documentation capture and doc-parity tests; production engines always use real crypto/clock. */
import { FileOut, TextOut } from "@/tools/client/shared/report";
import type { ApiSample, ApiTool } from "@/tools/client/api/core/spec";

const FIXED_TIME = 1_736_942_400_000; // 2025-01-15T12:00:00.000Z

async function withDeterministicDocEnv<T>(fn: () => Promise<T>): Promise<T> {
  const realNow = Date.now;
  const cryptoObj = globalThis.crypto as
    (Crypto & { getRandomValues?: Crypto["getRandomValues"]; randomUUID?: Crypto["randomUUID"] }) | undefined;
  const realGetRandom = typeof cryptoObj?.getRandomValues === "function" ? cryptoObj.getRandomValues.bind(cryptoObj) : undefined;
  const realRandomUuid = typeof cryptoObj?.randomUUID === "function" ? cryptoObj.randomUUID.bind(cryptoObj) : undefined;
  let state = 0x9e3779b9;
  const nextByte = (): number => {
    state = (Math.imul(state ^ (state >>> 15), 0x85ebca6b) + 0xc2b2ae35) >>> 0;
    return (state >>> 16) & 0xff;
  };
  Date.now = () => FIXED_TIME;
  if (cryptoObj && realGetRandom) {
    cryptoObj.getRandomValues = (<A extends ArrayBufferView>(arr: A): A => {
      const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
      for (let i = 0; i < bytes.length; i++) bytes[i] = nextByte();
      return arr;
    }) as typeof cryptoObj.getRandomValues;
  }
  if (cryptoObj && realRandomUuid) {
    cryptoObj.randomUUID = (() => {
      const b = new Uint8Array(16);
      for (let i = 0; i < 16; i++) b[i] = nextByte();
      b[6] = (b[6] & 0x0f) | 0x40;
      b[8] = (b[8] & 0x3f) | 0x80;
      const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
      return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}` as `${string}-${string}-${string}-${string}-${string}`;
    }) as Crypto["randomUUID"];
  }
  try {
    return await fn();
  } finally {
    Date.now = realNow;
    if (cryptoObj && realGetRandom) cryptoObj.getRandomValues = realGetRandom;
    if (cryptoObj && realRandomUuid) cryptoObj.randomUUID = realRandomUuid;
  }
}

export async function apiExampleOutput(tool: ApiTool, sample: ApiSample): Promise<string> {
  return withDeterministicDocEnv(async () => {
    const defaults = Object.fromEntries(tool.options.filter((o) => o.default !== undefined).map((o) => [o.name, o.default]));
    const options = { ...defaults, ...(sample.options ?? {}), ...(sample.input !== undefined ? { input: sample.input } : {}) };
    const r = await tool.run({ text: sample.input ?? "", options });
    if (r instanceof TextOut) return r.text.trimEnd();
    if (r instanceof FileOut)
      return JSON.stringify({ filename: r.filename, mime: r.blob.type || "application/octet-stream", ...(r.summary ?? {}) }, null, 2);
    return JSON.stringify(r, null, 2);
  });
}
