/* Categories 15-31 (GIF ... Video): one lookup used by the icon, guide and result-panel code. Each category's own lib/<prefix>-tools.ts classifies its slugs. */
import { gifGroupOf } from "@/lib/gif-tools";
import { seoGroupOf } from "@/lib/seo-tools";
import { secGroupOf } from "@/lib/sec-tools";
import { chartGroupOf } from "@/lib/chart-tools";
import { socGroupOf } from "@/lib/soc-tools";
import { acctGroupOf } from "@/lib/acct-tools";
import { bizGroupOf } from "@/lib/biz-tools";
import { prtGroupOf } from "@/lib/prt-tools";
import { projGroupOf } from "@/lib/proj-tools";
import { eduGroupOf } from "@/lib/edu-tools";
import { geoGroupOf } from "@/lib/geo-tools";
import { estGroupOf } from "@/lib/est-tools";
import { sciGroupOf } from "@/lib/sci-tools";
import { hlthGroupOf } from "@/lib/hlth-tools";
import { cookGroupOf } from "@/lib/cook-tools";
import { audioGroupOf } from "@/lib/audio-tools";
import { videoGroupOf } from "@/lib/video-tools";
import { dbGroupOf } from "@/lib/db-tools";
import { sysadminGroupOf } from "@/lib/sysadmin-tools";
import { apiGroupOf } from "@/lib/api-tools";
import { emailGroupOf } from "@/lib/email-tools";
import { homeGroupOf } from "@/lib/home-tools";
import { promptGroupOf } from "@/lib/prompt-tools";
import { legalGroupOf } from "@/lib/legal-tools";

export interface ExtraTool {
  /** the category's prefix, also its guide namespace: guide.<ns>.* */
  ns: string;
  group: string;
  extraKey: string;
}

const FINDERS: [string, (slug: string) => string | null][] = [
  ["gif", gifGroupOf],
  ["seo", seoGroupOf],
  ["sec", secGroupOf],
  ["chart", chartGroupOf],
  ["soc", socGroupOf],
  ["acct", acctGroupOf],
  ["biz", bizGroupOf],
  ["prt", prtGroupOf],
  ["proj", projGroupOf],
  ["edu", eduGroupOf],
  ["geo", geoGroupOf],
  ["est", estGroupOf],
  ["sci", sciGroupOf],
  ["hlth", hlthGroupOf],
  ["cook", cookGroupOf],
  ["audio", audioGroupOf],
  ["video", videoGroupOf],
  ["db", dbGroupOf],
  ["sysadmin", sysadminGroupOf],
  ["api", apiGroupOf],
  ["email", emailGroupOf],
  ["home", homeGroupOf],
  ["prompt", promptGroupOf],
  ["legal", legalGroupOf],
];

export function extraToolOf(slug: string): ExtraTool | null {
  for (const [ns, find] of FINDERS) {
    const group = find(slug);
    if (group) return { ns, group, extraKey: slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase()) };
  }
  return null;
}
