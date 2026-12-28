/* Client of the public short link API (/api/v1/public/short-links). The manage token travels only in the X-Manage-Token header. */
import { axiosClient } from "@/utils/axios";
import { getErrorMessage } from "@/lib/errors";

const API = "/api/v1/public/short-links";

export interface CreatedLink {
  url: string;
  ok: boolean;
  code: string | null;
  shortUrl: string | null;
  expiresAt: string | null;
  passwordProtected: boolean;
  manageToken: string | null;
  error: string | null;
}
export interface CreateResult {
  links: CreatedLink[];
  created: number;
  failed: number;
}
export interface Managed {
  code: string;
  shortUrl: string;
  url: string;
  createdAt: string;
  expiresAt: string | null;
  expired: boolean;
  passwordProtected: boolean;
  totalClicks: number;
  clicksLast30Days: number;
  daily: { day: string; count: number }[];
}
export interface AliasCheck {
  alias: string;
  available: boolean;
  reason: "INVALID" | "RESERVED" | "TAKEN" | null;
}

export class ShortLinkError extends Error {
  constructor(
    readonly errorCode: string,
    readonly status: number | null,
    message: string,
    readonly reason: string | null = null,
  ) {
    super(message);
    this.name = "ShortLinkError";
  }
}

const CODE_TEXT: Record<string, string> = {
  INVALID_TARGET: "The address is not allowed for a short link.",
  INVALID_ALIAS: "The alias must use a-z, 0-9, _ and - and be 3 to 32 characters long.",
  ALIAS_RESERVED: "That alias is reserved.",
  ALIAS_TAKEN: "That alias is already used.",
  RATE_LIMITED: "Too many requests. Wait a while and try again (30 new links per hour per client).",
  DAILY_CAP_REACHED: "The daily limit for new short links was reached. Try again tomorrow.",
  LINK_NOT_FOUND: "No short link with this code. The sample is not a real link: create one with the URL Shortener, then paste its link and manage token here.",
  LINK_EXPIRED: "This short link has expired.",
  MANAGE_TOKEN_INVALID: "The manage token is wrong or missing.",
  PASSWORD_REQUIRED: "This short link needs a password.",
  PASSWORD_INVALID: "Wrong password.",
  VALIDATION_ERROR: "Some input is not valid.",
};

function wrap(e: unknown): never {
  const res = (e as { response?: { status?: number; data?: { data?: { errorCode?: string; details?: { reason?: string } } } } } | null)
    ?.response;
  const code = res?.data?.data?.errorCode ?? "NETWORK";
  const reason = res?.data?.data?.details?.reason ?? null;
  throw new ShortLinkError(
    code,
    res?.status ?? null,
    `${code}${reason ? ` (${reason})` : ""}: ${CODE_TEXT[code] ?? getErrorMessage(e)}`,
    reason,
  );
}

export interface CreateBody {
  url?: string;
  urls?: string[];
  alias?: string;
  expiresInMinutes?: number;
  password?: string;
}
export async function createLinks(body: CreateBody): Promise<CreateResult> {
  try {
    return (await axiosClient.post<{ data: CreateResult }>(API, body)).data.data;
  } catch (e) {
    return wrap(e);
  }
}
export async function checkAlias(alias: string): Promise<AliasCheck> {
  try {
    return (await axiosClient.get<{ data: AliasCheck }>(`${API}/alias/${encodeURIComponent(alias)}`)).data.data;
  } catch (e) {
    return wrap(e);
  }
}
export async function manageGet(code: string, token: string): Promise<Managed> {
  try {
    return (await axiosClient.get<{ data: Managed }>(`${API}/${encodeURIComponent(code)}/manage`, { headers: { "X-Manage-Token": token } }))
      .data.data;
  } catch (e) {
    return wrap(e);
  }
}
export async function manageDelete(code: string, token: string): Promise<{ code: string; deleted: boolean }> {
  try {
    return (
      await axiosClient.delete<{ data: { code: string; deleted: boolean } }>(`${API}/${encodeURIComponent(code)}/manage`, {
        headers: { "X-Manage-Token": token },
      })
    ).data.data;
  } catch (e) {
    return wrap(e);
  }
}

/** The code of a short link given as a code or as a URL ending in /s/<code>. */
export function codeOf(text: string): string | null {
  const t = text.trim();
  const m = /(?:\/s\/)?([A-Za-z0-9_-]{3,32})\/?$/.exec(t.replace(/[?#].*$/, ""));
  return m && /^[A-Za-z0-9_-]{3,32}$/.test(m[1]) ? m[1] : null;
}
