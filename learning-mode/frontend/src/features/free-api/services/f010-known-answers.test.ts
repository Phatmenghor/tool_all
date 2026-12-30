import { Blob } from "node:buffer";
import { expect, it } from "vitest";
import type { AxiosAdapter } from "axios";
import type { Operation } from "../store/models/free-api-models";
import { freeApiClient, sendPlaygroundRequest } from "./free-api.service";

it("free-api sends fixture JSON and preserves an HTTP error response", async () => {
  const body = '{"detail":"fixture validation failed"}';
  const adapter: AxiosAdapter = async (config) => {
    expect(config.method).toBe("post");
    expect(config.url).toBe("https://example.test/api/items");
    expect(config.data).toBe('{"name":"item"}');
    expect(config.headers.get("Content-Type")).toBe("application/json");
    expect(config.headers.has("Authorization")).toBe(false);
    expect(config.withCredentials).toBe(false);
    expect(config.responseType).toBe("blob");
    expect(config.validateStatus?.(422)).toBe(true);
    return {
      config,
      status: 422,
      statusText: "Unprocessable Content",
      data: new Blob([body], { type: "application/json" }),
      headers: { "content-type": "application/json" },
    };
  };
  const previous = freeApiClient.defaults.adapter;
  freeApiClient.defaults.adapter = adapter;
  try {
    const result = await sendPlaygroundRequest({
      op: { method: "POST", path: "/api/items" } as Operation,
      url: "https://example.test/api/items",
      body: ' { "name": "item" } ',
      apiKey: "",
      practiceToken: "",
    });
    expect(result).toMatchObject({
      status: 422,
      size: Buffer.byteLength(body),
      text: body,
      mediaUrl: null,
      headers: { "content-type": "application/json" },
    });
  } finally {
    freeApiClient.defaults.adapter = previous;
  }
});
