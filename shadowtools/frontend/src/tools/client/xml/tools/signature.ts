/* XMLDSig 1.1 enveloped signatures for a bounded whole-document profile. */
import { runtimeT } from "@/i18n/runtime";
import { ClientToolError } from "../../shared/report";
import { canonicalXml } from "../core/canonical";
import { parseXml } from "../core/parse";
import { fromText, xmlText, type XmlTool } from "./spec";

const DS = "http://www.w3.org/2000/09/xmldsig#";
const C14N = "http://www.w3.org/TR/2001/REC-xml-c14n-20010315";
const ENVELOPED = DS + "enveloped-signature";
const DIGEST = "http://www.w3.org/2001/04/xmlenc#sha256";
const RSA = "http://www.w3.org/2001/04/xmldsig-more#rsa-sha256";
const EC = "http://www.w3.org/2001/04/xmldsig-more#ecdsa-sha256";
const XMLNS = "http://www.w3.org/2000/xmlns/";
const XML = "http://www.w3.org/XML/1998/namespace";
const encoder = new TextEncoder();

function invalid(): never {
  throw new ClientToolError("INVALID_XML_SIGNATURE", runtimeT("xmlTools.errors.signature"));
}

function b64(bytes: ArrayBuffer): string {
  let text = "";
  for (const byte of new Uint8Array(bytes)) text += String.fromCharCode(byte);
  return btoa(text);
}

function bytes(value: string): Uint8Array<ArrayBuffer> {
  try {
    return Uint8Array.from(atob(value.replace(/[\r\n\t ]/g, "")), (char) => char.charCodeAt(0));
  } catch {
    return invalid();
  }
}

const publicKey = { name: "publicKey", type: "textarea", required: true } as const;
const privateKey = { name: "privateKey", type: "password", required: true } as const;

async function importPem(pem: string, method: string, usage: "sign" | "verify"): Promise<CryptoKey> {
  const label = usage === "sign" ? "PRIVATE KEY" : "PUBLIC KEY";
  const header = `-----BEGIN ${label}-----`;
  const footer = `-----END ${label}-----`;
  pem = pem.trim();
  if (!pem.startsWith(header) || !pem.endsWith(footer)) invalid();
  const key = bytes(pem.slice(header.length, -footer.length));
  const algorithm = method === RSA ? { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" } : { name: "ECDSA", namedCurve: "P-256" };
  try {
    const imported = await crypto.subtle.importKey(usage === "sign" ? "pkcs8" : "spki", key, algorithm, false, [usage]);
    if (method === RSA && (imported.algorithm as RsaKeyAlgorithm).modulusLength < 2048) invalid();
    return imported;
  } catch {
    return invalid();
  } finally {
    key.fill(0);
  }
}

function signMethod(method: string): AlgorithmIdentifier | EcdsaParams {
  return method === RSA ? "RSASSA-PKCS1-v1_5" : { name: "ECDSA", hash: "SHA-256" };
}

function onlyChildren(node: Element, names: string[]): Element[] {
  const children = Array.from(node.children);
  if (children.length !== names.length || children.some((child, i) => child.namespaceURI !== DS || child.localName !== names[i])) invalid();
  return children;
}

/** Inclusive canonicalization of SignedInfo uses the namespaces in scope at that element. */
function signedInfoBytes(info: Element): Uint8Array<ArrayBuffer> {
  const doc = info.ownerDocument.implementation.createDocument(null, "", null);
  const copy = doc.importNode(info, true);
  const seen = new Set(Array.from(copy.attributes, (attr) => attr.name));
  for (let node = info.parentElement; node; node = node.parentElement) {
    for (const attr of Array.from(node.attributes)) {
      if (attr.namespaceURI === XML) invalid();
      if (attr.namespaceURI === XMLNS && !seen.has(attr.name)) {
        copy.setAttributeNS(XMLNS, attr.name, attr.value);
        seen.add(attr.name);
      }
    }
  }
  doc.append(copy);
  return encoder.encode(canonicalXml(doc, false));
}

function signatureNodes(doc: Document): Element[] {
  return Array.from(doc.getElementsByTagNameNS(DS, "Signature"));
}

async function documentDigest(doc: Document): Promise<string> {
  return b64(await crypto.subtle.digest("SHA-256", encoder.encode(canonicalXml(doc, false))));
}

export const signatureTools = {
  "xml-digital-signature-generator": fromText(
    async (source, opts) => {
      const doc = parseXml(source);
      if (signatureNodes(doc).length) invalid();
      const method = opts.choice("signatureAlgorithm", ["rsa", "ecdsa"], "rsa") === "rsa" ? RSA : EC;
      const key = await importPem(opts.str("privateKey", "", true, null, 16_384)!, method, "sign");
      const digest = await documentDigest(doc);
      const markup = `<ds:Signature xmlns:ds="${DS}"><ds:SignedInfo><ds:CanonicalizationMethod Algorithm="${C14N}"/><ds:SignatureMethod Algorithm="${method}"/><ds:Reference URI=""><ds:Transforms><ds:Transform Algorithm="${ENVELOPED}"/><ds:Transform Algorithm="${C14N}"/></ds:Transforms><ds:DigestMethod Algorithm="${DIGEST}"/><ds:DigestValue>${digest}</ds:DigestValue></ds:Reference></ds:SignedInfo><ds:SignatureValue/></ds:Signature>`;
      const signature = doc.importNode(parseXml(markup).documentElement, true);
      doc.documentElement.append(signature);
      const [info, value] = onlyChildren(signature, ["SignedInfo", "SignatureValue"]);
      value.textContent = b64(await crypto.subtle.sign(signMethod(method), key, signedInfoBytes(info)));
      const result = new XMLSerializer().serializeToString(doc);
      parseXml(result);
      return xmlText(result);
    },
    [privateKey, { name: "signatureAlgorithm", type: "text", default: "rsa" }],
  ),
  "xml-digital-signature-validator": fromText(
    async (source, opts) => {
      const doc = parseXml(source);
      const signatures = signatureNodes(doc);
      const [signature] = signatures;
      if (signatures.length !== 1 || signature.parentNode !== doc.documentElement) invalid();
      const [info, value] = onlyChildren(signature, ["SignedInfo", "SignatureValue"]);
      const [canonical, algorithm, reference] = onlyChildren(info, ["CanonicalizationMethod", "SignatureMethod", "Reference"]);
      const method = algorithm.getAttribute("Algorithm");
      if (canonical.getAttribute("Algorithm") !== C14N || (method !== RSA && method !== EC) || reference.getAttribute("URI") !== "")
        invalid();
      const [transforms, digestMethod, digestValue] = onlyChildren(reference, ["Transforms", "DigestMethod", "DigestValue"]);
      const [first, second] = onlyChildren(transforms, ["Transform", "Transform"]);
      if (
        first.getAttribute("Algorithm") !== ENVELOPED ||
        second.getAttribute("Algorithm") !== C14N ||
        digestMethod.getAttribute("Algorithm") !== DIGEST ||
        [canonical, algorithm, first, second, digestMethod, digestValue, value].some((element) => element.childElementCount)
      )
        invalid();
      const canonicalInfo = signedInfoBytes(info);
      signature.remove();
      const expected = await documentDigest(doc);
      const actual = digestValue.textContent?.replace(/[\t\n\r ]/g, "");
      const key = await importPem(opts.str("publicKey", "", true, null, 16_384)!, method, "verify");
      const signatureValid = await crypto.subtle.verify(signMethod(method), key, bytes(value.textContent ?? ""), canonicalInfo);
      return { valid: expected === actual && signatureValid, digestValid: expected === actual, signatureValid, algorithm: method };
    },
    [publicKey],
  ),
} satisfies Record<string, XmlTool>;
