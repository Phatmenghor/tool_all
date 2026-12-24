/* Builds binary and signing fixtures from scratch so no private key is stored. */
import { File as NodeFile } from "node:buffer";
import type { ClientToolInput } from "@/tools/types";
import type { XmlSample } from "@/tools/docs/xml/samples";

export async function keys(algorithm: "rsa" | "ecdsa", subtle = crypto.subtle) {
  const params =
    algorithm === "rsa"
      ? { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }
      : { name: "ECDSA", namedCurve: "P-256" };
  const pair = await subtle.generateKey(params, true, ["sign", "verify"]);
  function pem(label: string, value: ArrayBuffer): string {
    const data = btoa(String.fromCharCode(...new Uint8Array(value)));
    return `-----BEGIN ${label}-----\n${data}\n-----END ${label}-----`;
  }
  return {
    privateKey: pem("PRIVATE KEY", await subtle.exportKey("pkcs8", pair.privateKey)),
    publicKey: pem("PUBLIC KEY", await subtle.exportKey("spki", pair.publicKey)),
    signatureAlgorithm: algorithm,
  };
}

export async function sampleInput(slug: string, fixture: XmlSample): Promise<ClientToolInput> {
  const input: ClientToolInput = {
    text: fixture.source,
    options: {
      input: fixture.source,
      [slug.endsWith("-reference") ? "search" : "source"]: fixture.source,
      ...fixture.options,
    },
  };
  if (slug === "excel-to-xml") {
    const ExcelJS = (await import("exceljs")).default;
    const excel = new ExcelJS.Workbook();
    excel.addWorksheet("Orders").addRows([
      ["sku", "qty"],
      ["A01", "2"],
    ]);
    const file = new NodeFile([new Uint8Array(await excel.xlsx.writeBuffer())], "orders.xlsx");
    return { ...input, files: [file as unknown as File] };
  }
  if (slug === "xml-digital-signature-generator") {
    return { ...input, options: { ...input.options, ...(await keys("ecdsa")) } };
  }
  return input;
}
