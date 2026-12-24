/* Minimal typings for the parts of culori 4 (`culori/fn`, MIT) that the Color Tools use; the package ships no type declarations. */
declare module "culori/fn" {
  export interface CuloriColor {
    mode: string;
    alpha?: number;
    [channel: string]: number | string | undefined;
  }
  type Mode = unknown;
  export const modeRgb: Mode;
  export const modeLrgb: Mode;
  export const modeHsl: Mode;
  export const modeHsv: Mode;
  export const modeHwb: Mode;
  export const modeHsi: Mode;
  export const modeLab: Mode;
  export const modeLch: Mode;
  export const modeLab65: Mode;
  export const modeLch65: Mode;
  export const modeOklab: Mode;
  export const modeOklch: Mode;
  export const modeXyz50: Mode;
  export const modeXyz65: Mode;
  export const modeP3: Mode;
  export const modeA98: Mode;
  export const modeProphoto: Mode;
  export const modeRec2020: Mode;
  export function useMode(mode: Mode): unknown;
  export function parse(input: string): CuloriColor | undefined;
  export function converter(mode: string): (color: CuloriColor | string) => CuloriColor;
  export function formatCss(color: CuloriColor): string;
  export function inGamut(mode: string): (color: CuloriColor | string) => boolean;
  export function clampRgb(color: CuloriColor): CuloriColor;
  export function toGamut(dest?: string, mode?: string, delta?: unknown, jnd?: number): (color: CuloriColor | string) => CuloriColor;
  export function differenceEuclidean(mode?: string): (a: CuloriColor | string, b: CuloriColor | string) => number;
  export function interpolate(
    colors: (CuloriColor | string)[],
    mode?: string,
    overrides?: Record<string, unknown>,
  ): (t: number) => CuloriColor;
  export function wcagLuminance(color: CuloriColor | string): number;
  export function wcagContrast(a: CuloriColor | string, b: CuloriColor | string): number;
}
