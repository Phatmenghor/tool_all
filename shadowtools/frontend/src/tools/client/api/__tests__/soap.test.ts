import { describe, expect, it } from "vitest";
import { SOAP_TOOLS } from "../tools/soap";
import { expectToolsComplete } from "./helpers";

const SOAP_SLUGS = [
  "soap-api-client",
  "soap-request-builder",
  "soap-request-tester",
  "soap-response-viewer",
  "soap-envelope-generator",
  "soap-header-generator",
  "soap-body-generator",
  "soap-fault-generator",
  "soap-fault-analyzer",
  "soap-request-validator",
  "soap-response-validator",
  "soap-request-formatter",
  "soap-action-header-generator",
  "soap-1-1-request-builder",
  "soap-1-2-request-builder",
  "wsdl-viewer",
  "wsdl-editor",
  "wsdl-validator",
  "wsdl-generator",
  "wsdl-operation-extractor",
  "wsdl-to-soap-request-generator",
  "wsdl-to-java-client-generator",
  "wsdl-to-csharp-client-generator",
  "xml-rpc-request-builder",
  "xml-rpc-request-tester",
  "json-rpc-request-builder",
  "json-rpc-request-tester",
];

describe("soap tools", () => {
  it("are complete", async () => {
    expect(SOAP_SLUGS.length).toBe(27);
    await expectToolsComplete(SOAP_TOOLS, SOAP_SLUGS);
  }, 120000);
});
