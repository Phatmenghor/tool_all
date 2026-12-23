/* TLS evidence: from the public TLS scan API, or from pasted PEM / openssl s_client output. */
import { ScanError, scanTls, reasonText } from "@/features/scanner";
import type { TlsScanResult } from "@/features/scanner";
import { ClientToolError } from "../../shared/report";
import { parseSclient, viewsFromPem, viewsFromScan, type CertView, type SclientFacts } from "../analyze/cert";
import type { CommandHint, ScanReport } from "../analyze/report-model";
import { LOCAL_AGENT_NOTE, TARGET_NOT_ALLOWED_NOTE } from "./commands";
import { outcomeText, stopReport, type Mode } from "./evidence";

export interface TlsEvidence {
  mode: Mode;
  host: string | null;
  port: number;
  views: CertView[];
  scan: TlsScanResult | null;
  facts: SclientFacts | null;
  pemFailed: number;
  notes: string[];
}

/** host and port from "example.com", "example.com:8443" or "https://example.com:8443/path". */
export function hostPort(target: string): { host: string; port: number } {
  const t = target.trim();
  if (!t) throw new ClientToolError("MISSING_OPTION", "Enter the host name, for example example.com.");
  let u: URL;
  try {
    u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(t) ? t : `https://${t}`);
  } catch {
    throw new ClientToolError("INVALID_TARGET", `"${t.slice(0, 80)}" is not a valid host name.`);
  }
  return { host: u.hostname.replace(/^\[|\]$/g, ""), port: u.port ? Number(u.port) : 443 };
}

export type TlsCollected = { ev: TlsEvidence; stop?: undefined } | { ev?: undefined; stop: ScanReport };

export interface TlsCollectOptions {
  mode: Mode;
  target: string;
  pasted: string;
  title: string;
  commands: CommandHint[];
  protocols?: boolean;
  ciphers?: boolean;
  hsts?: boolean;
  now?: number;
}

/** Run the TLS scan or read the pasted certificate text. */
export async function collectTls(o: TlsCollectOptions): Promise<TlsCollected> {
  if (o.mode === "local") {
    if (!o.pasted.trim())
      throw new ClientToolError(
        "MISSING_OPTION",
        "Paste the output of openssl s_client -showcerts (or one or more PEM certificates) first.",
      );
    const { views, failed } = await viewsFromPem(o.pasted, o.now);
    const facts = parseSclient(o.pasted);
    if (!views.length && !facts.chain.length && !facts.notAfter)
      throw new ClientToolError(
        "INVALID_INPUT",
        "No certificate was found. Paste PEM blocks (-----BEGIN CERTIFICATE-----) or the output of openssl s_client / openssl x509 -dates.",
      );
    return {
      ev: {
        mode: "local",
        host: o.target.trim()
          ? o.target
              .trim()
              .replace(/^https?:\/\//, "")
              .split(/[/:]/)[0]!
          : null,
        port: 443,
        views,
        scan: null,
        facts,
        pemFailed: failed,
        notes: ["Parsed on this device. The certificate never left your browser.", LOCAL_AGENT_NOTE],
      },
    };
  }
  const { host, port } = hostPort(o.target);
  try {
    const r = await scanTls({
      host,
      port,
      checkProtocols: o.protocols ?? true,
      checkCiphers: o.ciphers ?? true,
      checkHsts: o.hsts ?? true,
    });
    if (r.outcome !== "OK") {
      const sr = stopReport(o.title, "public", `SCAN_${r.outcome}`, `Scan outcome: ${r.outcome}`, outcomeText(r.outcome), o.commands);
      return { stop: sr };
    }
    return {
      ev: {
        mode: "public",
        host,
        port,
        views: viewsFromScan(r),
        scan: r,
        facts: null,
        pemFailed: 0,
        notes: r.partial ? ["The scan hit its time limit, so some optional probes were skipped (partial result)."] : [],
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
            `${TARGET_NOT_ALLOWED_NOTE} ${reasonText(f.reason) ?? ""}`.trim(),
            o.commands,
            [LOCAL_AGENT_NOTE],
          ),
        };
      if (f.code === "INVALID_TARGET" || f.code === "VALIDATION_ERROR")
        throw new ClientToolError(f.code, "The host or port is not valid for the TLS scanner (ports: 443, 8443, 465, 636, 853, 993, 995).");
      throw new ClientToolError(
        f.code,
        f.code === "RATE_LIMITED"
          ? "Too many TLS scans from your network. Wait a minute and try again."
          : f.code === "SCAN_BUSY"
            ? "The scanner is busy. Try again in a few seconds."
            : f.message,
      );
    }
    throw e;
  }
}
