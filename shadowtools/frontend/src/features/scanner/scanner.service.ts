/* Public scanner API client: http, tls and dns checks of a public website. The only place that calls the scanner endpoints. */
import { axiosClient } from "@/utils/axios";
import { getErrorMessage } from "@/lib/errors";
import type {
  DnsScanRequest,
  DnsScanResult,
  HttpScanRequest,
  HttpScanResult,
  ScanErrorCode,
  ScanFailure,
  TlsScanRequest,
  TlsScanResult,
} from "./scanner.model";

const API = "/api/v1/public/scan";

/** Thrown by the scan functions; carries the stable error code of the API. */
export class ScanError extends Error {
  readonly failure: ScanFailure;

  constructor(failure: ScanFailure) {
    super(failure.message);
    this.name = "ScanError";
    this.failure = failure;
  }
}

interface ErrorBody {
  message?: string;
  data?: { errorCode?: string; details?: { reason?: string } };
}

const REASONS: Record<string, string> = {
  SCHEME_NOT_ALLOWED: "Only http:// and https:// addresses can be scanned.",
  PORT_NOT_ALLOWED: "That port is not allowed. Use 80, 443, 8000, 8008, 8080, 8443 or 8888.",
  CREDENTIALS_NOT_ALLOWED: "Addresses with a user name or password are refused.",
  HOSTNAME_BLOCKED: "That host name is internal (localhost, .local, .internal ...).",
  ADDRESS_BLOCKED: "That name resolves to a private, loopback, link-local or otherwise non-public address.",
  ADDRESS_FORM_NOT_ALLOWED: "Decimal, octal, hex or zone-id address forms are refused. Use the normal dotted form.",
  UNRESOLVABLE: "The name does not resolve to a public address.",
};

/** Human explanation of a scanner reason code. */
export const reasonText = (reason: string | null): string | null => (reason ? (REASONS[reason] ?? null) : null);

/** Turns any thrown value into a ScanFailure (code from the API body when there is one). */
export function toScanFailure(error: unknown): ScanFailure {
  const res = (error as { response?: { status?: number; data?: ErrorBody } } | null)?.response;
  const code = res?.data?.data?.errorCode as ScanErrorCode | undefined;
  const reason = res?.data?.data?.details?.reason ?? null;
  const status = res?.status ?? null;
  if (code) return { code, status, reason, message: getErrorMessage(error) };
  return { code: "NETWORK", status, reason: null, message: getErrorMessage(error) };
}

async function post<Req, Res>(path: string, body: Req): Promise<Res> {
  try {
    const res = await axiosClient.post<{ data: Res }>(`${API}/${path}`, body);
    return res.data.data;
  } catch (error) {
    throw new ScanError(toScanFailure(error));
  }
}

/** Real HTTP request from the server to a public URL, with redirect chain and timing. */
export const scanHttp = (body: HttpScanRequest): Promise<HttpScanResult> => post<HttpScanRequest, HttpScanResult>("http", body);

/** Real TLS inspection of a public host. */
export const scanTls = (body: TlsScanRequest): Promise<TlsScanResult> => post<TlsScanRequest, TlsScanResult>("tls", body);

/** Real DNS lookups through public resolvers. */
export const scanDns = (body: DnsScanRequest): Promise<DnsScanResult> => post<DnsScanRequest, DnsScanResult>("dns", body);
