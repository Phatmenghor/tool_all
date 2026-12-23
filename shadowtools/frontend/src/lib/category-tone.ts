/** A stable colourful gradient per category (from its slug), used by the icon tiles on cards and in the category sidebar. */
export function categoryGradient(slug?: string | null): string {
  let h = 0;
  for (const c of slug ?? "tool") h = (h * 31 + c.charCodeAt(0)) % 360;
  return `linear-gradient(135deg, hsl(${h} 85% 62%), hsl(${(h + 28) % 360} 85% 50%))`;
}

export function categoryGlow(slug?: string | null): string {
  let h = 0;
  for (const c of slug ?? "tool") h = (h * 31 + c.charCodeAt(0)) % 360;
  return `0 10px 24px -10px hsl(${h} 85% 55% / 0.55)`;
}
