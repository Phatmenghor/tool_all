/* The JwtTool contract: one engine + options + samples + bilingual doc text per slug; plus option builders and report helpers. */
import { Opts } from "../../shared/opts";
import { TextOut, type EngineResult, type ReportEngine } from "../../shared/report";
import type { Pair } from "./errors";

export type { Pair } from "./errors";
export type OptionType = "textarea" | "text" | "number" | "boolean" | "password" | "select";

export interface JwtOption {
  name: string;
  type: OptionType;
  default?: string | number | boolean;
  required?: boolean;
  min?: number;
  max?: number;
  options?: readonly { value: string; label?: string; labelKh?: string }[];
  /** EN + KH label and help; common names fall back to LABELS below */
  label?: Pair;
  help?: Pair;
  placeholder?: string;
}

export type SampleValues = Record<string, string | number | boolean>;

/** Which documentation template family the tool belongs to (security notes, error tables, verify commands). */
export type Family =
  | "decode"
  | "validate"
  | "algorithm"
  | "claims"
  | "lifecycle"
  | "jws"
  | "jwe"
  | "jwk"
  | "keys"
  | "oauth"
  | "security"
  | "codegen"
  | "testing"
  | "reference";

export interface JwtTool {
  nameKh: string;
  family: Family;
  overview: Pair;
  purpose: Pair;
  whenToUse: Pair;
  useCase: Pair;
  options: readonly JwtOption[];
  run: ReportEngine;
  /** [basic, advanced]: fixed inputs. Deterministic tools must give identical output on every run. */
  samples: readonly [SampleValues, SampleValues];
  /** true when the output contains fresh random values (keys, ids): docs verify the output SHAPE instead of exact text */
  random?: boolean;
  /** true when the tool legitimately outputs key material (key generators, JWK/PEM converters): the contract test skips the secret-echo check */
  emitsKeys?: boolean;
  related?: string;
  /** honest per-tool limits */
  limits?: Pair;
  /** how to verify the result with an independent tool (shell command), shown in the docs */
  verifyCommand?: string;
  verifyLabel?: Pair;
}

/** Builds an engine from a function over typed options. */
export function form(run: (o: Opts) => EngineResult | Promise<EngineResult>): ReportEngine {
  return ({ options }) => run(new Opts(options));
}

// ---------------------------------------------------------------------------------------------- option builders
export const textarea = (name: string, extra: Partial<JwtOption> = {}): JwtOption => ({ name, type: "textarea", ...extra });
export const text = (name: string, def = "", extra: Partial<JwtOption> = {}): JwtOption => ({ name, type: "text", default: def, ...extra });
export const secretBox = (name: string, extra: Partial<JwtOption> = {}): JwtOption => ({ name, type: "password", ...extra });
export const num = (name: string, def: number, min?: number, max?: number, extra: Partial<JwtOption> = {}): JwtOption => ({
  name,
  type: "number",
  default: def,
  min,
  max,
  ...extra,
});
export const bool = (name: string, def = false, extra: Partial<JwtOption> = {}): JwtOption => ({
  name,
  type: "boolean",
  default: def,
  ...extra,
});
export const select = (name: string, values: readonly string[], def: string, extra: Partial<JwtOption> = {}): JwtOption => ({
  name,
  type: "select",
  default: def,
  options: values.map((value) => ({ value })),
  ...extra,
});

export const tokenOpt = textarea("token", { required: true });
export const keyOpt = textarea("key", { required: true });
export const nowOpt = text("now", "");
export const skewOpt = num("clockSkew", 60, 0, 86400);

export const ALG_VALUES = [
  "HS256",
  "HS384",
  "HS512",
  "RS256",
  "RS384",
  "RS512",
  "PS256",
  "PS384",
  "PS512",
  "ES256",
  "ES384",
  "ES512",
  "ES256K",
  "EdDSA",
] as const;

/** Plain JSON result file. */
export const jsonOut = (v: unknown, name = "result.json"): TextOut =>
  new TextOut(JSON.stringify(v, null, 2) + "\n", name, "application/json");
export const textOut = (s: string, name: string, meta: Record<string, unknown> = {}, mime = "text/plain"): TextOut =>
  new TextOut(s, name, mime, meta);

/** The sentence every decode-only result carries. */
export const DECODE_NOTICE =
  "Decoded only. The signature was NOT verified and the claims were NOT validated: anyone can create a token with any content. Never trust these values until the signature and claims are verified with the right key.";
export const decodeOnly = () => ({ performed: false as const, notice: DECODE_NOTICE });
