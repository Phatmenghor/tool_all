/** App configuration: env. */
export function getBackendApiUrl(): string {
  return (process.env.BACKEND_API_URL || getPublicApiUrl() || "http://localhost:8081").replace(/\/$/, "");
}

export function getApiBaseUrl(): string {
  return (getPublicApiUrl() || "").replace(/\/$/, "");
}

export function getSiteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
}

export function getSiteName(): string {
  return process.env.NEXT_PUBLIC_SITE_NAME || "ShadowTools";
}

export function getMediaUrl(): string {
  return (followPageHost(process.env.NEXT_PUBLIC_MEDIA_URL ?? "http://localhost:8390") ?? "").replace(/\/+$/, "");
}

export function getFreeApiUrl(): string {
  return followPageHost(process.env.NEXT_PUBLIC_FREE_API_URL || "http://localhost:8082") as string;
}

export function getGoogleClientId(): string | undefined {
  return process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** In a browser opened on another machine of the network (http://<lan-ip>:3000), a localhost service URL follows the page's own host,
 * so the site works from any address without a rebuild. Servers, remote URLs and visits from localhost are left unchanged. */
export function followPageHost(url: string | undefined, page?: Pick<Location, "hostname">): string | undefined {
  const where = page ?? (typeof window === "undefined" ? undefined : window.location);
  if (!url || !where || LOCAL_HOSTS.has(where.hostname)) return url;
  try {
    const u = new URL(url);
    if (!LOCAL_HOSTS.has(u.hostname)) return url;
    u.hostname = where.hostname;
    return u.toString().replace(/\/$/, "");
  } catch {
    return url;
  }
}

export function getPublicApiUrl(): string | undefined {
  return followPageHost(process.env.NEXT_PUBLIC_API_BASE_URL);
}
