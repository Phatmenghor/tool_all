/* Option specs and readers shared by every public-or-local diagnostic tool (mode switch, target, pasted output). */
import type { ClientToolInput } from "@/tools/types";
import { Opts } from "../../shared/opts";
import { area, sel, txt, type OptSpec } from "../tools/common";
import type { Mode } from "./evidence";

export const MODE_OPT: OptSpec = sel(
  "mode",
  "Mode",
  "public",
  [
    ["public", "Public website (real scan from our server)"],
    ["local", "Local project (paste curl / openssl / dig output)"],
  ],
  { help: "Public mode sends only the address to our scanner. Local mode parses what you paste, entirely in your browser." },
);

export const targetOpt = (def = "https://example.com/", label = "Website address (public mode)"): OptSpec =>
  txt("target", label, def, {
    placeholder: def,
    help: "http:// or https:// address, or just the host name. Localhost and private addresses are refused by the public scanner.",
  });

export const pasteOpt = (sample: string, label = "Pasted output (local mode)", rows = 12): OptSpec =>
  area("input", label, sample, { rows, help: "Local mode reads this text. It never leaves your browser." });

/** The standard three options of a public-or-local tool. */
export const netOpts = (sample: string, pasteLabel?: string, target?: string): OptSpec[] => [
  MODE_OPT,
  targetOpt(target),
  pasteOpt(sample, pasteLabel),
];

export interface NetInput {
  o: Opts;
  mode: Mode;
  target: string;
  pasted: string;
}

/** Read mode, target and pasted text from the engine input (the main text box is also accepted as pasted text). */
export function readNet(input: ClientToolInput): NetInput {
  const o = new Opts(input.options);
  const mode = o.choice("mode", ["public", "local"] as const, "public");
  const pasted = o.str("input", "") || input.text || "";
  return { o, mode, target: o.str("target", "") ?? "", pasted };
}
