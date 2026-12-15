"use client";

/* Gallery of watermark styles: every card is a tiny page drawn from the same style definition the PDF engine uses,
 * with the user's own text and colour, so the card you tap is what you get. */
import { cn } from "@/lib/utils";
import { OverlaySvg, measureText } from "@/components/tools/pdf/overlay-svg";
import { WATERMARK_STYLES, layoutWatermark, type WatermarkFont, type WatermarkStyle } from "@/tools/pdf/watermark-styles";

interface Props {
  value: string;
  onChange: (style: WatermarkStyle) => void;
  text: string;
  color: string;
  font?: WatermarkFont;
  disabled?: boolean;
}

/** Mini page drawn by the same layout the PDF engine uses (A4 in points), so a card is a faithful picture of the result. */
function Thumb({ style: s, text, color, font = "sans" }: { style: WatermarkStyle; text: string; color: string; font?: WatermarkFont }) {
  const label = (text || "CONFIDENTIAL").trim().slice(0, 24) || "CONFIDENTIAL";
  const ops = layoutWatermark({
    text: label, style: s, baseSize: 44 * (label.length > 14 ? 0.75 : 1), opacity: s.opacity ?? 0.25, angle: s.rotation, color, font,
    pageW: 595, pageH: 842, measure: (sz) => measureText(label, font, sz),
  });
  return (
    <div className="relative w-full overflow-hidden rounded-md border border-border bg-white shadow-sm" style={{ aspectRatio: "1 / 1.414" }} aria-hidden="true">
      <div className="absolute inset-x-[12%] top-[10%] space-y-[6%]">
        {[70, 95, 85, 95, 60].map((w, i) => <div key={i} className="h-[2px] rounded-full bg-slate-200" style={{ width: `${w}%` }} />)}
      </div>
      <OverlaySvg ops={ops} pageW={595} pageH={842} boost={2} />
    </div>
  );
}

export function WatermarkStylePicker({ value, onChange, text, color, font, disabled }: Props) {
  const groups = Array.from(new Set(WATERMARK_STYLES.map((s) => s.group)));
  return (
    <div className="space-y-4" data-testid="watermark-style-picker">
      {groups.map((g) => (
        <div key={g} className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{g}</p>
          <div role="radiogroup" aria-label={`${g} watermark styles`} className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
            {WATERMARK_STYLES.filter((s) => s.group === g).map((s) => {
              const on = value === s.id;
              return (
                <button key={s.id} type="button" role="radio" aria-checked={on} disabled={disabled} data-testid={`wm-style-${s.id}`} onClick={() => onChange(s)}
                  className={cn("group space-y-1.5 rounded-xl border p-1.5 text-left transition", on ? "border-primary bg-primary/10 ring-2 ring-primary/40" : "border-border/70 hover:border-primary/50 hover:bg-muted/40", disabled && "opacity-60")}>
                  <Thumb style={s} text={text} color={color} font={font} />
                  <span className={cn("block truncate px-0.5 text-[11px] font-medium", on ? "text-primary" : "text-foreground")}>{s.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
