export const CATALOG_SEARCH_MAX_LENGTH = 100;

export function getBackendApiUrl(): string {
  return process.env.BACKEND_API_URL?.trim() || "http://127.0.0.1:8081";
}

export function getMediaMiddlewareUrl(): string {
  return process.env.MEDIA_MIDDLEWARE_URL?.trim() || "http://127.0.0.1:8390";
}
