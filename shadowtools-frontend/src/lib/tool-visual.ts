/* A fitting icon and colour for every tool, chosen from its slug (merge -> combine, rotate -> rotate, ...). */
import {
  ArrowUpDown, Combine, FileCode2, FileDiff, FileImage, FileInput, FileOutput, FilePenLine, FileSpreadsheet, FileText,
  ImageUp, Info, ListOrdered, Lock, LockOpen, Minimize2, Presentation, RotateCw, Scissors, SignatureIcon, Stamp, Trash2, Type, Wrench,
  type LucideIcon,
} from "lucide-react";

export interface ToolVisual {
  Icon: LucideIcon;
  /** CSS gradient for the icon tile */
  gradient: string;
  /** soft glow colour for the tile shadow */
  glow: string;
}

const g = (h1: number, h2: number): Pick<ToolVisual, "gradient" | "glow"> => ({
  gradient: `linear-gradient(135deg, hsl(${h1} 88% 62%), hsl(${h2} 88% 50%))`,
  glow: `0 10px 24px -10px hsl(${h1} 88% 55% / 0.6)`,
});

const RULES: { match: RegExp; Icon: LucideIcon; hue: [number, number] }[] = [
  { match: /merge|combine/, Icon: Combine, hue: [265, 285] },
  { match: /split/, Icon: Scissors, hue: [24, 8] },
  { match: /compress|optimi[sz]e|reduce/, Icon: Minimize2, hue: [158, 172] },
  { match: /rotate/, Icon: RotateCw, hue: [330, 345] },
  { match: /rearrange|reorder|organi[sz]e/, Icon: ArrowUpDown, hue: [38, 24] },
  { match: /delete|remove/, Icon: Trash2, hue: [2, 350] },
  { match: /extract/, Icon: FileOutput, hue: [195, 210] },
  { match: /page-numbers/, Icon: ListOrdered, hue: [280, 300] },
  { match: /watermark/, Icon: Stamp, hue: [210, 230] },
  { match: /sign/, Icon: SignatureIcon, hue: [240, 258] },
  { match: /protect|encrypt/, Icon: Lock, hue: [225, 245] },
  { match: /unlock|decrypt/, Icon: LockOpen, hue: [45, 30] },
  { match: /metadata|info/, Icon: Info, hue: [188, 202] },
  { match: /compar|diff/, Icon: FileDiff, hue: [170, 190] },
  { match: /edit|annotate/, Icon: FilePenLine, hue: [48, 36] },
  { match: /html|code/, Icon: FileCode2, hue: [252, 270] },
  { match: /text-to/, Icon: Type, hue: [200, 218] },
  { match: /jpg-to|png-to|image-to/, Icon: ImageUp, hue: [340, 355] },
  { match: /pdf-to-(jpg|png|image)/, Icon: FileImage, hue: [14, 0] },
  { match: /pdf-to-excel|excel/, Icon: FileSpreadsheet, hue: [140, 156] },
  { match: /pdf-to-power|power/, Icon: Presentation, hue: [20, 6] },
  { match: /pdf-to-word|word/, Icon: FileInput, hue: [214, 228] },
];

export function toolVisual(slug: string): ToolVisual {
  const rule = RULES.find((r) => r.match.test(slug));
  if (rule) return { Icon: rule.Icon, ...g(rule.hue[0], rule.hue[1]) };
  let h = 0;
  for (const c of slug) h = (h * 31 + c.charCodeAt(0)) % 360;
  return { Icon: slug.includes("pdf") ? FileText : Wrench, ...g(h, (h + 30) % 360) };
}
