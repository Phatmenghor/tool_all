/* JSON Tools (browser-side). The engines are split by job; this file only joins them and hands each one its options and files. */
import { Opts } from "../shared/opts";
import { pickSlugs, type ReportEngine } from "../shared/report";
import { CLIENT_CATEGORY_SLUGS } from "../slugs";
import { ADVANCED_TOOLS } from "./advanced";
import { CODE_TOOLS } from "./codegen";
import { CONVERT_TOOLS } from "./convert";
import { EDIT_TOOLS } from "./edit";
import { SCHEMA_TOOLS } from "./schema";

type RawFn = (o: Opts, files?: File[]) => ReturnType<ReportEngine>;
const wrap = (map: Record<string, RawFn>): Record<string, ReportEngine> =>
  Object.fromEntries(Object.entries(map).map(([k, fn]) => [k, (input) => fn(new Opts(input.options), input.files)]));

// XML and YAML converters reuse CODE_TOOLS; only the JSON tools print the main class first.
const rootFirst = (map: Record<string, RawFn>): Record<string, RawFn> =>
  Object.fromEntries(Object.entries(map).map(([k, fn]) => [k, (o, files) => fn(new Opts({ ...o.raw, rootFirst: true }), files)]));

export const JSON_ENGINES: Record<string, ReportEngine> = pickSlugs(
  { ...wrap(EDIT_TOOLS), ...wrap(CONVERT_TOOLS), ...wrap(rootFirst(CODE_TOOLS)), ...wrap(SCHEMA_TOOLS), ...wrap(ADVANCED_TOOLS) },
  CLIENT_CATEGORY_SLUGS["json-tools"],
);
