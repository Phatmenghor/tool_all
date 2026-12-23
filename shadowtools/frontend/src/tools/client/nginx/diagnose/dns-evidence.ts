/* DNS evidence: from the public DNS scan API, or from pasted `dig` / `nslookup` output. */
import { ScanError, scanDns, reasonText } from "@/features/scanner";
import type { DnsRecord, DnsStatus, DnsType } from "@/features/scanner";
import { ClientToolError } from "../../shared/report";
import type { CommandHint, ScanReport } from "../analyze/report-model";
import { LOCAL_AGENT_NOTE, TARGET_NOT_ALLOWED_NOTE, hostOf } from "./commands";
import { stopReport, type Mode } from "./evidence";

export interface DnsEvidence {
  mode: Mode;
  name: string;
  results: { type: DnsType; status: DnsStatus; records: DnsRecord[] }[];
  totalMs: number | null;
  notes: string[];
}

const TYPES: DnsType[] = ["A", "AAAA", "CNAME", "MX", "TXT", "NS", "SOA", "CAA", "PTR"];

/** Parse `dig +noall +answer` (or full dig output) and nslookup answers. Only answer lines are used. */
export function parseDig(text: string): { name: string; results: DnsEvidence["results"]; status: string | null } {
  const byType = new Map<DnsType, DnsRecord[]>();
  let name = "";
  let status: string | null = null;
  for (const raw of text.replace(/\r/g, "").split("\n")) {
    const line = raw.trim();
    if (!line || (line.startsWith(";") && !/status:/.test(line))) continue;
    const st = /status:\s*(\w+)/.exec(line);
    if (st) {
      status = st[1]!;
      continue;
    }
    const m = /^(\S+)\s+(\d+)\s+IN\s+([A-Z]+)\s+(.+)$/.exec(line);
    if (m && (TYPES as string[]).includes(m[3]!)) {
      const type = m[3] as DnsType;
      const data = m[4]!.trim();
      if (!name) name = m[1]!.replace(/\.$/, "");
      const fields: Record<string, unknown> = {};
      if (type === "MX") {
        const mm = /^(\d+)\s+(\S+)$/.exec(data);
        if (mm) {
          fields.priority = Number(mm[1]);
          fields.exchange = mm[2]!.replace(/\.$/, "");
        }
      } else if (type === "TXT") fields.strings = [...data.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((x) => x[1]);
      else if (type === "CAA") {
        const cc = /^(\d+)\s+(\w+)\s+"?([^"]*)"?$/.exec(data);
        if (cc) Object.assign(fields, { flags: Number(cc[1]), tag: cc[2], value: cc[3] });
      }
      const list = byType.get(type) ?? [];
      list.push({
        name: m[1]!.replace(/\.$/, ""),
        ttl: Number(m[2]),
        data: type === "TXT" ? [...data.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((x) => x[1]).join("") || data : data.replace(/\.$/, ""),
        fields,
      });
      byType.set(type, list);
      continue;
    }
    const ns = /^Address(?:es)?:\s*(.+)$/.exec(line);
    if (ns && !/#\d+$/.test(ns[1]!)) {
      for (const a of ns[1]!.split(/[\s,]+/)) {
        const type: DnsType = a.includes(":") ? "AAAA" : "A";
        const list = byType.get(type) ?? [];
        list.push({ name, ttl: 0, data: a, fields: {} });
        byType.set(type, list);
      }
    }
  }
  return { name, status, results: [...byType].map(([type, records]) => ({ type, status: "OK" as DnsStatus, records })) };
}

export type DnsCollected = { ev: DnsEvidence; stop?: undefined } | { ev?: undefined; stop: ScanReport };

/** Run the DNS scan or parse the pasted dig output. */
export async function collectDns(o: {
  mode: Mode;
  target: string;
  pasted: string;
  types: DnsType[];
  title: string;
  commands: CommandHint[];
}): Promise<DnsCollected> {
  if (o.mode === "local") {
    if (!o.pasted.trim()) throw new ClientToolError("MISSING_OPTION", "Paste the output of dig (or nslookup) first.");
    const p = parseDig(o.pasted);
    if (!p.results.length && !p.status)
      throw new ClientToolError("INVALID_INPUT", "No DNS answer was found. Use dig +noall +answer, or paste full dig output.");
    const results = p.results.length
      ? p.results
      : [
          {
            type: "A" as DnsType,
            status: (p.status === "NXDOMAIN" ? "NXDOMAIN" : p.status === "SERVFAIL" ? "SERVFAIL" : "NODATA") as DnsStatus,
            records: [],
          },
        ];
    return {
      ev: {
        mode: "local",
        name: p.name || hostOf(o.target),
        results,
        totalMs: null,
        notes: ["Parsed on this device from the pasted text.", LOCAL_AGENT_NOTE],
      },
    };
  }
  const name = hostOf(o.target);
  if (!o.target.trim()) throw new ClientToolError("MISSING_OPTION", "Enter a host name, for example example.com.");
  try {
    const r = await scanDns({ name, types: o.types });
    return {
      ev: {
        mode: "public",
        name: r.name,
        results: r.results,
        totalMs: r.totalMs,
        notes: ["Answers come from public recursive resolvers (1.1.1.1 and 8.8.8.8), not from your own DNS."],
      },
    };
  } catch (e) {
    if (e instanceof ScanError) {
      const f = e.failure;
      if (f.code === "TARGET_NOT_ALLOWED")
        return {
          stop: stopReport(
            o.title,
            "public",
            "TARGET_NOT_ALLOWED",
            "Target not allowed",
            `${TARGET_NOT_ALLOWED_NOTE} Internal names (localhost, .local, .internal, single labels) are not resolved by the public service. ${reasonText(f.reason) ?? ""}`.trim(),
            o.commands,
            [LOCAL_AGENT_NOTE],
          ),
        };
      if (f.code === "INVALID_TARGET" || f.code === "VALIDATION_ERROR") throw new ClientToolError(f.code, "That is not a valid host name.");
      throw new ClientToolError(
        f.code,
        f.code === "RATE_LIMITED"
          ? "Too many DNS lookups from your network. Wait a minute and try again."
          : f.code === "SCAN_BUSY"
            ? "The scanner is busy. Try again in a few seconds."
            : f.message,
      );
    }
    throw e;
  }
}
