/* Seeded identifier helpers shared by the generators: UUID v4 shape, MongoDB ObjectId shape, ULID-like. */
import type { Rng } from "./rng";

/** UUID v4 layout drawn from the seeded generator (not for security). */
export function uuidV4(r: Rng): string {
  const h = r.chars(32, "0123456789abcdef").split("");
  h[12] = "4";
  h[16] = "89ab"[r.int(0, 3)];
  const s = h.join("");
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}

/** 24-hex ObjectId: 4 time bytes (from the anchor) + 8 random bytes. */
export function objectId(r: Rng, anchorMs: number): string {
  return (
    Math.floor(anchorMs / 1000)
      .toString(16)
      .padStart(8, "0") + r.chars(16, "0123456789abcdef")
  );
}
