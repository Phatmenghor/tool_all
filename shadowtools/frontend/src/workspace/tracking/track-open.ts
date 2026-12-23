/* Tool-open tracking: one fire-and-forget request per intentional open. Sends only the tool slug and a random open id. Never inputs, files or results. */
import { getApiBaseUrl } from "@/config/env";
import { getToken } from "@/utils/local-storage/token";

export const TRACK_PATH = "/api/v1/public/tool-usage/track";
const SESSION_KEY = "st.track.last";
/** A second mount of the same tool inside this window is a re-render or reload, not a new open. */
export const DEDUPE_WINDOW_MS = 2000;

let last: { slug: string; at: number } | null = null;

/** Makes a random id for one tool open. */
export function newOpenId(): string {
  const c = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID();
  const b = new Uint8Array(16);
  c?.getRandomValues?.(b);
  if (!c?.getRandomValues) for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** True when this slug was already counted a moment ago (StrictMode double effect, fast re-mount or a reload). */
export function isDuplicateOpen(slug: string, now = Date.now()): boolean {
  if (last && last.slug === slug && now - last.at < DEDUPE_WINDOW_MS) return true;
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (raw) {
      const s = JSON.parse(raw) as { slug?: string; at?: number };
      if (s.slug === slug && typeof s.at === "number" && now - s.at < DEDUPE_WINDOW_MS) return true;
    }
  } catch {
    /* storage unavailable: the in-memory guard still applies */
  }
  return false;
}

function remember(slug: string, now: number) {
  last = { slug, at: now };
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ slug, at: now }));
  } catch {
    /* ignore */
  }
}

/** Sends the record. Returns false when it was skipped as a duplicate. Never throws and never waits for the answer. */
export function trackToolOpen(slug: string, openId: string = newOpenId()): boolean {
  if (typeof window === "undefined" || !slug) return false;
  const now = Date.now();
  if (isDuplicateOpen(slug, now)) return false;
  remember(slug, now);
  try {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    void fetch(`${getApiBaseUrl()}${TRACK_PATH}`, {
      method: "POST",
      headers,
      body: JSON.stringify({ toolSlug: slug, openId }),
      keepalive: true,
      credentials: "omit",
    }).catch(() => undefined);
  } catch {
    /* tracking must never break a tool */
  }
  return true;
}

/** Test helper. */
export function resetTrackingForTests() {
  last = null;
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
}
