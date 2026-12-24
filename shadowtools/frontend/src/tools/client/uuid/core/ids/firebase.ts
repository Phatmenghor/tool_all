/* Firebase push ID: 8 characters of 48-bit time, then 12 random characters that are incremented inside one millisecond. */
import { env } from "../env";
import { fail } from "../errors";
import { checkMs, invalid } from "./common";

export const PUSH_CHARS = "-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz";
export const PUSH_RE = /^[-0-9A-Z_a-z]{20}$/;

export class PushIdState {
  private last = -1;
  private rand = new Uint8Array(12);

  next(now = env.now()): string {
    let ms = checkMs(now, 2 ** 48 - 1);
    if (ms > this.last) {
      this.rand = env.random(12).map((b) => b & 63);
    } else {
      ms = this.last;
      let i = 11;
      while (i >= 0 && this.rand[i] === 63) {
        this.rand[i] = 0;
        i -= 1;
      }
      if (i < 0) fail("idOverflow");
      this.rand[i] += 1;
    }
    this.last = ms;
    let time = "";
    for (let v = ms, i = 0; i < 8; i += 1, v = Math.floor(v / 64)) time = PUSH_CHARS[v % 64] + time;
    return time + Array.from(this.rand, (r) => PUSH_CHARS[r]).join("");
  }
}

export function decodePushId(s: string): { timestampMs: number; randomChars: string } {
  if (!PUSH_RE.test(s)) invalid("Firebase push ID");
  let ms = 0;
  for (const c of s.slice(0, 8)) ms = ms * 64 + PUSH_CHARS.indexOf(c);
  return { timestampMs: ms, randomChars: s.slice(8) };
}
