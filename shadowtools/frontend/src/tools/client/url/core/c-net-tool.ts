/* Factory of the single-target HTTP tools: parse the target, call the scanner, hand the response to an analyzer, say what was not seen. */
import type { HttpScanResult } from "@/features/scanner";
import type { Opts } from "../../shared/opts";
import { inputD, invalid, tool, type Def } from "./c-kit";
import { NOT_SEEN, failText, fetchHttp, methodOpt, probeOpt, refusedReport, targetUrl } from "./c-net";
import { statusClass } from "./c-net-analyze";
import type { Pair, Sample, UrlTool } from "./spec";

export const HTTP_LIMIT: Pair = [
  "The request is made by the ShadowTools server to public http(s) addresses only; it reads at most 4 KB of the body and follows at most 5 redirects. Private, loopback and internal addresses are refused.",
  "សំណើត្រូវបានធ្វើដោយម៉ាស៊ីនបម្រើ ShadowTools ទៅអាសយដ្ឋាន http(s) សាធារណៈតែប៉ុណ្ណោះ៖ វាអាន body យ៉ាងច្រើន ៤ KB ហើយដើរតាម redirect យ៉ាងច្រើន ៥។ អាសយដ្ឋានឯកជន loopback និងខាងក្នុងត្រូវបានបដិសេធ។",
];
export const joinLimit = (extra: Pair): Pair => [`${extra[0]} ${HTTP_LIMIT[0]}`, `${extra[1]} ${HTTP_LIMIT[1]}`];

export interface NetDef extends Pick<Def, "kh" | "ov" | "use" | "related" | "refs"> {
  limit: Pair;
  samples: [Sample, Sample];
  options?: Def["options"];
  /** Request method; the user can change it when `methodChoice` is set. */
  method?: "GET" | "HEAD";
  methodChoice?: boolean;
  follow?: boolean;
  body?: boolean;
  /** The URL actually requested (default: the target). */
  request?: (u: URL, o: Opts) => string;
  analyze: (r: HttpScanResult, requested: string, o: Opts) => Record<string, unknown>;
  inputHelp?: Pair;
}

export const netTool = (d: NetDef): UrlTool =>
  tool({
    kh: d.kh,
    ov: d.ov,
    use: d.use,
    limit: joinLimit(d.limit),
    input: true,
    volatile: true,
    options: [
      inputD(
        d.inputHelp ?? [
          "The public URL to check (https:// is added when missing).",
          "URL សាធារណៈដែលត្រូវពិនិត្យ (https:// ត្រូវបានបន្ថែមពេលមិនមាន)។",
        ],
      ),
      ...(d.methodChoice ? [methodOpt] : []),
      ...(d.options ?? []),
      probeOpt,
    ],
    samples: d.samples,
    related: d.related,
    refs: d.refs,
    run: async (o, text) => {
      const u = targetUrl(text);
      const requested = d.request ? d.request(u, o) : u.href;
      const f = await fetchHttp(requested, {
        method: d.methodChoice ? (o.str("method", "GET") as "GET" | "HEAD") : (d.method ?? "GET"),
        follow: d.follow ?? true,
        body: d.body ?? false,
      });
      if (!f.ok) {
        if (f.blocked) return await refusedReport(requested, f, o);
        return invalid(failText(f));
      }
      const r = f.res;
      return {
        target: requested,
        outcome: r.outcome,
        status: r.status,
        statusClass: statusClass(r.status),
        ...d.analyze(r, requested, o),
        notSeen: NOT_SEEN,
        requestedFrom: "ShadowTools server",
      };
    },
  });
