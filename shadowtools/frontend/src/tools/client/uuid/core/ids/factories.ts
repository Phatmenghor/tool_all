/* Per-run generators by scheme name: a fresh state each call, so one run is ordered and documentation output stays reproducible. */
import { fail } from "../errors";
import { formatUuid, V7State } from "../uuid";
import { Cuid2State, CuidState } from "./cuid";
import { PushIdState } from "./firebase";
import { Flake128State, FlakeState, LAYOUTS, flake128Text } from "./flake";
import { newKsuid } from "./ksuid";
import { ObjectIdState } from "./objectid";
import { TsidState, tsidText } from "./tsid";
import { UlidState } from "./ulid";
import { XidState } from "./xid";

/** Schemes whose value embeds the creation time. */
export const SORTABLE = ["ulid", "uuid-v7", "ksuid", "xid", "objectid", "tsid", "snowflake", "firebase"] as const;
/** Schemes that need a unique node (worker, machine or shard) number to stay collision free. */
export const NODE_SCHEMES = ["snowflake", "sonyflake", "instagram", "tsid", "flake"] as const;
export const ALL_SCHEMES = [...new Set([...SORTABLE, ...NODE_SCHEMES, "cuid", "cuid2"])] as const;

export type Scheme = (typeof ALL_SCHEMES)[number];

/** Seconds-resolution schemes: values inside one second are not time ordered (random or counter part decides). */
export const SECOND_SCHEMES: readonly string[] = ["ksuid", "xid", "objectid"];

const layoutKey = (scheme: string) => (scheme === "snowflake" ? "twitter" : scheme);

export function makeScheme(scheme: string, node = 0): (now: number) => string {
  switch (scheme) {
    case "ulid": {
      const s = new UlidState();
      return (now) => s.next(now);
    }
    case "uuid-v7": {
      const s = new V7State();
      return (now) => formatUuid(s.next(now));
    }
    case "ksuid":
      return (now) => newKsuid(now);
    case "xid": {
      const s = new XidState();
      return (now) => s.next(now);
    }
    case "objectid": {
      const s = new ObjectIdState();
      return (now) => s.next(now);
    }
    case "tsid": {
      const s = new TsidState(node % 1024);
      return (now) => tsidText(s.next(now));
    }
    case "firebase": {
      const s = new PushIdState();
      return (now) => s.next(now);
    }
    case "cuid": {
      const s = new CuidState();
      return (now) => s.next(now);
    }
    case "cuid2": {
      const s = new Cuid2State();
      return (now) => s.next(24, now);
    }
    case "flake": {
      const s = new Flake128State(BigInt(node));
      return (now) => flake128Text(s.next(now), "hex");
    }
    case "snowflake":
    case "sonyflake":
    case "instagram": {
      const layout = LAYOUTS[layoutKey(scheme)];
      const s = new FlakeState(layout, node % 2 ** layout.nodeBits);
      return (now) => s.next(now).toString();
    }
    default:
      return fail("invalidRange");
  }
}

/** Node count of a scheme (for option limits). */
export const nodeLimit = (scheme: string): number =>
  scheme === "flake" ? 2 ** 48 : scheme === "tsid" ? 1024 : LAYOUTS[layoutKey(scheme)] ? 2 ** LAYOUTS[layoutKey(scheme)].nodeBits : 1;
