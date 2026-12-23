/* Turns the option values into what the player can show or play live (see PreviewEffects). Pure, so it can be tested. */
import type { OptionValues } from "@/components/tools/options-form";
import { NO_EFFECTS, type PreviewEffects } from "./media-player";
import { clamp, ratioOf } from "./media-utils";

const num = (v: unknown, def: number) => {
  const n = Number(v);
  return v !== undefined && v !== null && String(v).trim() !== "" && Number.isFinite(n) ? n : def;
};

const TURN: Record<string, number> = { "0": 0, "90cw": 90, "180": 180, "90ccw": 270 };

/** `values` should already have the tool's defaults filled in. */
export function effectsFor(slug: string, values: OptionValues): PreviewEffects {
  const fx: PreviewEffects = { ...NO_EFFECTS };
  switch (slug) {
    case "audio-speed-pitch-changer":
      fx.speed = clamp(num(values.speed, 1), 0.5, 2);
      fx.keepPitch = String(values.pitch ?? "keep") !== "change";
      break;
    case "video-speed-changer":
      fx.speed = clamp(num(values.speed, 1), 0.25, 4);
      fx.muted = String(values.audio ?? "keep") === "mute";
      break;
    case "audio-volume-normalizer-booster":
      if (String(values.mode ?? "gain") === "gain") fx.gainDb = clamp(num(values.gain_db, 0), -40, 40);
      break;
    case "audio-noise-reduction-highpass-filter":
      fx.highpassHz = Math.max(0, num(values.highpass, 0));
      break;
    case "video-mute-remove-audio":
      fx.muted = true;
      break;
    case "video-rotate-flip-editor": {
      fx.rotate = TURN[String(values.rotate ?? "0")] ?? 0;
      const flip = String(values.flip ?? "none");
      fx.flipH = flip === "h" || flip === "both";
      fx.flipV = flip === "v" || flip === "both";
      break;
    }
    case "video-resizer-aspect-ratio-cropper": {
      const ratio = String(values.ratio ?? "original");
      const r = ratio === "original" ? null : ratio === "custom" ? ratioOf(String(values.custom_ratio ?? "")) : ratioOf(ratio);
      const fit = String(values.fit ?? "crop");
      if (r) fx.crop = { ratio: r, fit: fit === "pad" || fit === "stretch" ? fit : "crop" };
      break;
    }
    default:
  }
  return fx;
}

const ORDER = [0, 90, 180, 270];
/** One step of the rotate buttons, in the option's own words. */
export function rotateStep(current: unknown, dir: 1 | -1): string {
  const deg = TURN[String(current ?? "0")] ?? 0;
  const next = ORDER[(ORDER.indexOf(deg) + (dir === 1 ? 1 : 3)) % 4];
  return next === 90 ? "90cw" : next === 270 ? "90ccw" : String(next);
}

/** Fade lengths (seconds) as the audio trimmer reads them: fade_in / fade_out win over the "fade" choice. */
export function fadeOf(values: OptionValues): { inSec: number; outSec: number } {
  const both = num(values.fade, 0);
  return { inSec: Math.max(0, num(values.fade_in, both)), outSec: Math.max(0, num(values.fade_out, both)) };
}
