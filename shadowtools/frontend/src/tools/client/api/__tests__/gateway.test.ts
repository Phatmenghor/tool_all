import { describe, expect, it } from "vitest";
import { parse as parseYaml } from "yaml";
import { parse as parseNginx } from "../../nginx/parser";
import { GATEWAY_TOOLS } from "../tools/gateway";
import { expectToolsComplete, runSample } from "./helpers";

const GATEWAY_SLUGS = [
  "api-gateway-route-generator",
  "api-gateway-configuration-generator",
  "nginx-api-gateway-configuration-generator",
  "kong-api-gateway-configuration-generator",
  "spring-cloud-gateway-configuration-generator",
  "apache-apisix-configuration-generator",
  "traefik-api-route-generator",
  "envoy-api-route-generator",
  "api-reverse-proxy-configuration-generator",
  "api-request-header-transformation-generator",
  "api-response-header-transformation-generator",
  "api-path-rewrite-generator",
  "api-routing-rule-generator",
  "api-load-balancing-configuration-generator",
  "api-cache-configuration-generator",
  "api-gateway-rate-limit-generator",
  "api-gateway-authentication-generator",
  "api-gateway-timeout-generator",
  "api-gateway-retry-generator",
  "api-gateway-cors-generator",
  "api-gateway-logging-configuration-generator",
  "api-gateway-health-check-generator",
] as const;

describe("API Gateway & Integration tools", () => {
  it("every gateway tool satisfies the ApiTool contract", async () => {
    await expectToolsComplete(GATEWAY_TOOLS, GATEWAY_SLUGS);
  });

  it("emits parseable YAML for all YAML gateway outputs and parseable Nginx for Nginx outputs", async () => {
    for (const slug of GATEWAY_SLUGS) {
      const tool = GATEWAY_TOOLS[slug];
      for (const sample of tool.samples) {
        const { text, result } = await runSample(tool, sample);
        const mime = (result as { mime?: string }).mime;
        const filename = (result as { filename?: string }).filename ?? "";
        if (mime === "application/yaml") {
          const doc = parseYaml(text);
          expect(doc && typeof doc === "object", `${slug} YAML parses`).toBe(true);
        } else if (filename.endsWith(".conf")) {
          const parsed = parseNginx(text);
          expect(parsed.issues, `${slug} Nginx syntax issues`).toEqual([]);
          expect(parsed.nodes.length, `${slug} Nginx nodes`).toBeGreaterThan(0);
        }
      }
    }
  });

  it("rejects hostile/injection inputs cleanly across all gateways", async () => {
    await expect(
      runSample(GATEWAY_TOOLS["api-gateway-route-generator"], { options: { gateway: "nginx", host: "evil.com; return 200 ok;" } }),
    ).rejects.toThrow();
    await expect(
      runSample(GATEWAY_TOOLS["api-gateway-route-generator"], { options: { gateway: "kong", path: "/v1/../../etc/passwd" } }),
    ).rejects.toThrow();
    await expect(
      runSample(GATEWAY_TOOLS["api-gateway-route-generator"], {
        options: { gateway: "envoy", upstream: "http://user:pass@internal:8080" },
      }),
    ).rejects.toThrow();
    await expect(runSample(GATEWAY_TOOLS["api-gateway-cors-generator"], { options: { gateway: "kong", origins: "*" } })).rejects.toThrow();
    await expect(
      runSample(GATEWAY_TOOLS["api-request-header-transformation-generator"], {
        options: { gateway: "nginx", setHeaders: "X-Bad Header: ok" },
      }),
    ).rejects.toThrow();
    await expect(
      runSample(GATEWAY_TOOLS["api-request-header-transformation-generator"], {
        options: { gateway: "nginx", setHeaders: "X-Test: ok\u0000bad" },
      }),
    ).rejects.toThrow();
    const quoted = await runSample(GATEWAY_TOOLS["api-request-header-transformation-generator"], {
      options: { gateway: "nginx", setHeaders: 'X-Test: a"; return 200 "pwned' },
    });
    expect(parseNginx(quoted.text).issues).toEqual([]);
    await expect(
      runSample(GATEWAY_TOOLS["api-gateway-authentication-generator"], {
        options: { gateway: "envoy", scheme: "jwt", issuer: "http://insecure.example" },
      }),
    ).rejects.toThrow();
  });

  it("keeps authentication configs sensitive and free of real secrets", async () => {
    const auth = GATEWAY_TOOLS["api-gateway-authentication-generator"];
    expect(auth.sensitive).toBe(true);
    const { text } = await runSample(auth, { options: { gateway: "kong", scheme: "api-key" } });
    expect(text).toContain("API_KEY_PLACEHOLDER");
    const logOut = await runSample(GATEWAY_TOOLS["api-gateway-logging-configuration-generator"], { options: { gateway: "traefik" } });
    expect(logOut.text).toContain("Authorization: drop");
    expect(logOut.text).toContain("Cookie: drop");
  });
});
