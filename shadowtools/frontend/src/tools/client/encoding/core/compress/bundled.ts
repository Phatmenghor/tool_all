/* Bundled Brotli (encode + decode) and Zstandard (decode) codecs, loaded lazily so they work in every browser and stay out of the main bundle.
   `brotli` embeds its WebAssembly encoder inside the JS (no .wasm asset to serve); `fzstd` is plain JS. */
import { concat } from "../bytes";
import { Guard, corrupt } from "./guard";

/** Brotli quality for the tool's 1-9 level: 1-6 map to themselves, then 8, 9 and 11. */
const QUALITY = [0, 1, 2, 3, 4, 5, 6, 8, 9, 11, 11, 11];
export const brotliQuality = (level: number): number => QUALITY[Math.max(0, Math.min(QUALITY.length - 1, Math.round(level)))];

/** Largest array the Brotli decoder may allocate on top of the guard (one 16 MiB meta-block or the 16 MiB window ring buffer). */
const BROTLI_SLACK = (1 << 24) + 4096;

export async function brotliCompressBundled(data: Uint8Array, level: number): Promise<Uint8Array> {
  if (!data.length) return Uint8Array.of(0x3b); // the library returns nothing for empty input; 0x3b is the canonical empty Brotli stream
  const { compress } = await import("brotli");
  const out = await compress(data, { quality: brotliQuality(level), mode: 0, lgwin: 22 });
  if (!out) return corrupt("Brotli", "the encoder failed on this input");
  return out;
}

/** The pure-JS decoder is synchronous and sizes its buffers from meta-block headers, so while it runs every large allocation is charged to the guard. */
export async function brotliDecompressBundled(data: Uint8Array, guard: Guard): Promise<Uint8Array> {
  const { decompress } = await import("brotli");
  const g = globalThis as { Uint8Array: Uint8ArrayConstructor };
  const Native = g.Uint8Array;
  const Capped: Uint8ArrayConstructor = new Proxy(Native, {
    construct(target, args: unknown[], newTarget): object {
      const n = args[0];
      if (typeof n === "number" && n > BROTLI_SLACK) guard.limit(n - BROTLI_SLACK);
      return Reflect.construct(target, args, newTarget);
    },
  });
  let out: Uint8Array;
  g.Uint8Array = Capped;
  try {
    out = decompress(data);
  } catch (e) {
    if (e instanceof Error && e.name === "ClientToolError") throw e;
    return corrupt("Brotli", "invalid or truncated stream");
  } finally {
    g.Uint8Array = Native;
  }
  guard.limit(out.length);
  return out;
}

/** Streams a Zstandard decode so a bomb is stopped as soon as the guard trips. */
export async function zstdDecompressBundled(data: Uint8Array, guard: Guard): Promise<Uint8Array> {
  const { Decompress } = await import("fzstd");
  const parts: Uint8Array[] = [];
  let tripped: unknown = null;
  const d = new Decompress((chunk) => {
    if (tripped) return;
    try {
      guard.add(chunk.length);
      parts.push(chunk);
    } catch (e) {
      tripped = e;
    }
  });
  try {
    const SLICE = 1 << 16;
    for (let i = 0; i < data.length && !tripped; i += SLICE)
      d.push(data.subarray(i, Math.min(i + SLICE, data.length)), i + SLICE >= data.length);
    if (data.length === 0) d.push(data, true);
  } catch (e) {
    if (tripped) throw tripped;
    return corrupt("Zstandard", e instanceof Error ? e.message : "invalid or truncated stream");
  }
  if (tripped) throw tripped;
  return concat(...parts);
}
