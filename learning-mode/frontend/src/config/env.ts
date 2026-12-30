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
  return process.env.NEXT_PUBLIC_SITE_NAME || "Learning Mode";
}

export function getMediaUrl(): string {
  return (process.env.NEXT_PUBLIC_MEDIA_URL ?? "http://localhost:8390").replace(/\/+$/, "");
}

export function getFreeApiUrl(): string {
  return process.env.NEXT_PUBLIC_FREE_API_URL || "http://localhost:8082";
}

export function getGoogleClientId(): string | undefined {
  return process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
}

export function getPublicApiUrl(): string | undefined {
  return process.env.NEXT_PUBLIC_API_BASE_URL;
}
