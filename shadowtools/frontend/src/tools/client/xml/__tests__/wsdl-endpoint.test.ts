/* Regression tests for WSDL generator endpoint URL validation and known-answer WSDL 1.1 output. */
import { describe, expect, it } from "vitest";
import { ClientToolError, TextOut } from "../../shared/report";
import { XML_ENGINES } from "..";

describe("wsdl-generator endpoint validation", () => {
  const run = XML_ENGINES["wsdl-generator"];

  it("rejects malformed and non-HTTP endpoint URLs with a localized ClientToolError instead of TypeError", async () => {
    for (const endpoint of ["not-a-url", "ftp://example.org/soap", "https://user:pass@example.org/soap", "https://example.org/soap#frag"]) {
      let caught: unknown;
      try {
        await run({ text: "urn:orders", options: { endpoint } });
      } catch (err) {
        caught = err;
      }
      expect(caught, endpoint).toBeInstanceOf(ClientToolError);
      expect((caught as ClientToolError).code, endpoint).toBe("INVALID_WSDL");
    }
  });

  it("emits a valid WSDL 1.1 service document with the exact SOAP address for a valid HTTPS endpoint", async () => {
    const result = await run({
      text: "urn:orders",
      options: { operation: "LookupOrder", service: "OrdersService", endpoint: "https://example.org/orders" },
    });
    expect(result).toBeInstanceOf(TextOut);
    const text = (result as TextOut).text;
    expect(text).toContain('targetNamespace="urn:orders"');
    expect(text).toContain('<message name="LookupOrderRequest">');
    expect(text).toContain('<service name="OrdersService">');
    expect(text).toContain('<soap:address location="https://example.org/orders"/>');
  });
});
