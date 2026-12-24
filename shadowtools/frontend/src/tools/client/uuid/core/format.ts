/* Shared option groups and list formatting for UUID tools. */
import type { Opts } from "../../shared/opts";
import { formatUuid, type Uuid } from "./uuid";
import { hyphensOpt, upperOpt, type IdOption } from "./spec";

export const formatOpts: IdOption[] = [
  upperOpt,
  hyphensOpt,
  { name: "braces", type: "boolean", default: false },
  { name: "urn", type: "boolean", default: false },
];

export const formatOf = (o: Opts) => ({
  upper: o.bool("uppercase", false),
  hyphens: o.bool("hyphens", true),
  braces: o.bool("braces", false),
  urn: o.bool("urn", false),
});

export const fmtAll = (o: Opts, list: readonly Uuid[]): string[] => {
  const f = formatOf(o);
  return list.map((u) => formatUuid(u, f));
};
