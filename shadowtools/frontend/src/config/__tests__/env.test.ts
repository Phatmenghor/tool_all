import { describe, expect, it } from "vitest";
import { followPageHost } from "../env";

describe("followPageHost", () => {
  it("moves a localhost API url to the host the page was opened on", () => {
    expect(followPageHost("http://localhost:8081", { hostname: "192.168.1.20" })).toBe("http://192.168.1.20:8081");
    expect(followPageHost("http://127.0.0.1:8081/", { hostname: "laptop.lan" })).toBe("http://laptop.lan:8081");
  });

  it("leaves everything else unchanged", () => {
    expect(followPageHost("http://localhost:8081", { hostname: "localhost" })).toBe("http://localhost:8081");
    expect(followPageHost("https://api.example.com", { hostname: "192.168.1.20" })).toBe("https://api.example.com");
    expect(followPageHost(undefined, { hostname: "192.168.1.20" })).toBeUndefined();
    expect(followPageHost("not a url", { hostname: "192.168.1.20" })).toBe("not a url");
  });
});
