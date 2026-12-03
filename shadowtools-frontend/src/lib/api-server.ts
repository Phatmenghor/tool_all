import "server-only";
import { notFound } from "next/navigation";
import { getLocale } from "@/i18n/server";

const BASE = (process.env.BACKEND_API_URL || process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8081").replace(/\/$/, "");

export interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
}

async function safeLocale(): Promise<string> {
  try {
    return await getLocale();
  } catch {
    return "en";
  }
}

/**
 * Server-side GET against the backend for SSR / metadata / sitemap. 404 -> Next's notFound(); any other failure throws so a
 * backend outage renders the error boundary (HTTP 500) instead of caching an empty page that search engines could index.
 */
export async function serverGet<T>(path: string, revalidate = 60): Promise<T> {
  const locale = await safeLocale();
  const res = await fetch(`${BASE}${path}`, { next: { revalidate }, headers: { Accept: "application/json", "Accept-Language": locale } });
  if (res.status === 404) notFound();
  if (!res.ok) throw new Error(`Backend ${res.status} for ${path}`);
  const body = (await res.json()) as ApiEnvelope<T>;
  return body.data;
}

export async function serverGetOptional<T>(path: string, fallback: T, revalidate = 60): Promise<T> {
  try {
    const locale = await safeLocale();
    const res = await fetch(`${BASE}${path}`, { next: { revalidate }, headers: { Accept: "application/json", "Accept-Language": locale } });
    if (!res.ok) return fallback;
    const body = (await res.json()) as ApiEnvelope<T>;
    return body.data ?? fallback;
  } catch {
    return fallback;
  }
}

export async function serverPost<T>(path: string, payload: unknown, revalidate = 60): Promise<T> {
  const locale = await safeLocale();
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", "Accept-Language": locale },
    body: JSON.stringify(payload),
    next: { revalidate },
  });
  if (!res.ok) throw new Error(`Backend ${res.status} for ${path}`);
  return ((await res.json()) as ApiEnvelope<T>).data;
}
