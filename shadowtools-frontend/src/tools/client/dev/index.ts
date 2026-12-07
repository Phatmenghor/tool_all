/* Developer Tools (all 68 tools, 100% browser-side). */
import type { ReportEngine } from "../shared/report";
import { Opts } from "../shared/opts";
import { DATA_TOOLS } from "./data";
import { ENCODING_TOOLS } from "./encoding";
import { SECURITY_TOOLS } from "./security";
import { TEXT_DEV_TOOLS } from "./text";
import { WEB_TOOLS } from "./web";
import { NET_TOOLS } from "./net";

type RawFn = (o: Opts) => ReturnType<ReportEngine>;
const wrap = (map: Record<string, RawFn>): Record<string, ReportEngine> =>
  Object.fromEntries(Object.entries(map).map(([k, fn]) => [k, (input) => fn(new Opts(input.options))]));

export const DEV_ENGINES: Record<string, ReportEngine> = {
  ...wrap(DATA_TOOLS),
  ...wrap(ENCODING_TOOLS),
  ...wrap(SECURITY_TOOLS),
  ...wrap(TEXT_DEV_TOOLS),
  ...wrap(WEB_TOOLS),
  ...wrap(NET_TOOLS),
};
