import { Blob } from "node:buffer";
import { expect, it } from "vitest";
import type { Operation } from "../store/models/free-api-models";
import { freeApiClient, sendPlaygroundRequest } from "./free-api.service";

it("reports UTF-8 response bytes separately from character length", async () => {
  const previous = freeApiClient.defaults.adapter;
  freeApiClient.defaults.adapter = async (config) => {
    expect(config.method).toBe("get");
    expect(config.url).toBe("https://example.test/item");
    expect(config.data).toBeUndefined();
    return { config, status: 200, statusText: "OK", headers: {}, data: new Blob(["ក!"], { type: "text/plain" }) };
  };
  try {
    expect(
      await sendPlaygroundRequest({
        op: { method: "GET", path: "/item" } as Operation,
        url: "https://example.test/item",
        apiKey: "",
        practiceToken: "",
      }),
    ).toMatchObject({ status: 200, size: 4, text: "ក!", mediaUrl: null });
  } finally {
    freeApiClient.defaults.adapter = previous;
  }
});
