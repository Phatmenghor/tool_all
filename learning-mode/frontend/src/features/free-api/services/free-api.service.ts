/**
 * Free API - playground request runner.
 * Sends the selected endpoint to the free API with a plain axios instance (no login token, no
 * cookies) so only the API key and the practice token the student typed are ever sent.
 */
import { getFreeApiUrl, getPublicApiUrl } from "@/config/env";
import axios from "axios";
import { Operation } from "../store/models/free-api-models";

/** Where the free API lives and where the platform (API key management) lives. */
export const freeApiOrigin = getFreeApiUrl();
export const platformOrigin = getPublicApiUrl() || "";

export const freeApiClient = axios.create({ withCredentials: false, timeout: 30000, responseType: "blob", validateStatus: () => true });

export interface PlaygroundRequest {
  op: Operation;
  url: string;
  apiKey: string;
  practiceToken: string;
  body?: string;
  files?: File[];
  signal?: AbortSignal;
}

export interface PlaygroundResult {
  status: number;
  millis: number;
  size: number;
  headers: Record<string, string>;
  text: string;
  /** Object URL for image or video answers; the caller revokes it. */
  mediaUrl: string | null;
}

/** Sends one request and measures it. Never throws for HTTP errors: they are shown as answers. */
export async function sendPlaygroundRequest(request: PlaygroundRequest): Promise<PlaygroundResult> {
  const headers: Record<string, string> = {};
  if (request.apiKey) headers["X-API-Key"] = request.apiKey;
  if (request.practiceToken) headers.Authorization = `Bearer ${request.practiceToken}`;
  let data: FormData | string | undefined;
  if (request.files) {
    const form = new FormData();
    const field = request.op.path.endsWith("multiple") ? "files" : "file";
    request.files.forEach((file) => form.append(field, file));
    data = form;
  } else if (request.body !== undefined) {
    data = JSON.stringify(JSON.parse(request.body));
    headers["Content-Type"] = "application/json";
  }
  const started = performance.now();
  const response = await freeApiClient.request<Blob>({
    method: request.op.method,
    url: request.url,
    headers,
    data,
    signal: request.signal,
  });
  const blob = response.data;
  const isMedia = /^(image|video)\//.test(blob.type);
  return {
    status: response.status,
    millis: Math.round(performance.now() - started),
    size: blob.size,
    headers: Object.fromEntries(Object.entries(response.headers).map(([k, v]) => [k, String(v)])),
    text: isMedia ? "" : await blob.text(),
    mediaUrl: isMedia ? URL.createObjectURL(blob) : null,
  };
}

/** True when the free API answers; used to show the "API unavailable" notice. */
export async function isFreeApiOnline(): Promise<boolean> {
  try {
    return (await axios.get(`${freeApiOrigin}/v3/api-docs`, { timeout: 6000, withCredentials: false })).status === 200;
  } catch {
    return false;
  }
}

/** Builds the Postman collection for every documented endpoint, including auth headers and sample JSON bodies. */
export function buildPostmanCollection(operations: Operation[]) {
  return {
    info: { name: "Learning Mode Free API", schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json" },
    item: operations.map((o) => {
      const accountOnly = o.path.includes("/api-keys");
      const sendsJson = ["POST", "PUT", "PATCH"].includes(o.method) && !o.upload;
      const header = [
        accountOnly
          ? { key: "Authorization", value: "Bearer YOUR_ACCESS_TOKEN" }
          : { key: "X-API-Key", value: "YOUR_API_KEY" },
        ...(sendsJson ? [{ key: "Content-Type", value: "application/json" }] : []),
      ];
      return {
        name: o.id,
        request: {
          method: o.method,
          header,
          url: (accountOnly ? platformOrigin : freeApiOrigin) + o.path.replace("{id}", "1"),
          ...(sendsJson ? { body: { mode: "raw", raw: JSON.stringify(o.example, null, 2) } } : {}),
        },
      };
    }),
  };
}
