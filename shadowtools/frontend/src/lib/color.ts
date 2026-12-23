/**
 * Reads what people type into a colour field and returns a normalized "#rrggbb", or null when it is not a colour.
 * Accepts "#1d4ed8", "1d4ed8", "#fff", "fff", "rgb(29, 78, 216)", "29,78,216" and CSS colour names ("red", "navy").
 */
const HEX6 = /^#?([0-9a-f]{6})$/i;
const HEX3 = /^#?([0-9a-f]{3})$/i;
const RGB = /^(?:rgba?\s*\()?\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*(?:[,/]\s*[\d.]+%?\s*)?\)?$/i;

const toHex = (n: number) =>
  Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, "0");

export function parseColor(input: string | null | undefined): string | null {
  const s = (input ?? "").trim();
  if (!s) return null;
  let m = HEX6.exec(s);
  if (m) return `#${m[1].toLowerCase()}`;
  m = HEX3.exec(s);
  if (m)
    return `#${m[1]
      .split("")
      .map((c) => c + c)
      .join("")
      .toLowerCase()}`;
  m = RGB.exec(s);
  if (m) {
    const [r, g, b] = [m[1], m[2], m[3]].map(Number);
    if ([r, g, b].every((v) => v >= 0 && v <= 255)) return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
    return null;
  }
  return namedColor(s);
}

/** CSS colour names, resolved by the browser's own canvas parser (null outside a browser or for unknown names). */
function namedColor(name: string): string | null {
  if (!/^[a-z]{3,25}$/i.test(name) || typeof document === "undefined") return null;
  try {
    const ctx = document.createElement("canvas").getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#010203"; // sentinel: an unknown name leaves it unchanged
    ctx.fillStyle = name;
    const v = String(ctx.fillStyle).toLowerCase();
    if (v === "#010203" && name.toLowerCase() !== "#010203") return null;
    return HEX6.test(v) ? v : parseColor(v);
  } catch {
    return null;
  }
}
