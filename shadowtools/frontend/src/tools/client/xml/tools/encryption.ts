/* XML Encryption 1.1 EncryptedData with an out-of-band AES-256-GCM key. */
import { runtimeT } from "@/i18n/runtime";
import { ClientToolError } from "../../shared/report";
import { declaration, parseXml } from "../core/parse";
import { fromText, xmlText, type XmlTool } from "./spec";

const NS = "http://www.w3.org/2001/04/xmlenc#";
const METHOD = "http://www.w3.org/2009/xmlenc11#aes256-gcm";
const IV_SIZE = 12;
const TAG_SIZE = 16;
const keyOption = { name: "encryptionKey", type: "password", required: true } as const;

function reject(code: string, message: string): never {
  throw new ClientToolError(code, runtimeT(message));
}

async function importKey(hex: string, usage: KeyUsage): Promise<CryptoKey> {
  if (!/^[\da-f]{64}$/i.test(hex)) reject("INVALID_KEY", "xmlTools.errors.key");
  const key = Uint8Array.from(hex.match(/../g)!, (byte) => Number.parseInt(byte, 16));
  try {
    return await crypto.subtle.importKey("raw", key, "AES-GCM", false, [usage]);
  } finally {
    key.fill(0);
  }
}

export const encryptionTools = {
  "xml-encryption": fromText(
    async (source, opts) => {
      parseXml(source);
      const header = source.match(declaration)?.[1];
      if (header?.match(/\bencoding\s*=\s*(['"])(?!UTF-8\1)/i)) reject("INVALID_XML", "xmlTools.errors.utf8");
      const bytes = new TextEncoder().encode(source);
      if (bytes.length > 140_000) reject("XML_LIMIT", "xmlTools.errors.limit");
      const key = await importKey(opts.str("encryptionKey", "", true, null, 64)!, "encrypt");
      const iv = crypto.getRandomValues(new Uint8Array(IV_SIZE));
      const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, tagLength: 128 }, key, bytes));
      const payload = new Uint8Array(iv.length + ciphertext.length);
      payload.set(iv);
      payload.set(ciphertext, iv.length);
      let binary = "";
      for (const byte of payload) binary += String.fromCharCode(byte);
      const result = `<EncryptedData xmlns="${NS}"><EncryptionMethod Algorithm="${METHOD}"/><CipherData><CipherValue>${btoa(binary)}</CipherValue></CipherData></EncryptedData>`;
      return xmlText(result);
    },
    [keyOption],
  ),
  "xml-decryption": fromText(
    async (source, opts) => {
      const root = parseXml(source).documentElement;
      const [method, cipherData] = Array.from(root.children);
      const value = cipherData?.firstElementChild;
      const same = (node: Element | undefined | null, name: string) => node?.namespaceURI === NS && node.localName === name;
      if (
        !same(root, "EncryptedData") ||
        root.childElementCount !== 2 ||
        !same(method, "EncryptionMethod") ||
        method?.childElementCount ||
        method?.getAttribute("Algorithm") !== METHOD ||
        !same(cipherData, "CipherData") ||
        cipherData?.childElementCount !== 1 ||
        !same(value, "CipherValue") ||
        value?.childElementCount
      ) {
        reject("INVALID_ENCRYPTED_XML", "xmlTools.errors.encrypted");
      }
      const base64 = value?.textContent?.replace(/[\r\n\t ]/g, "") ?? "";
      let payload: Uint8Array<ArrayBuffer>;
      try {
        payload = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
      } catch {
        reject("INVALID_ENCRYPTED_XML", "xmlTools.errors.encrypted");
      }
      if (payload.length <= IV_SIZE + TAG_SIZE) reject("INVALID_ENCRYPTED_XML", "xmlTools.errors.encrypted");
      const key = await importKey(opts.str("encryptionKey", "", true, null, 64)!, "decrypt");
      let plaintext: string;
      try {
        const bytes = await crypto.subtle.decrypt(
          { name: "AES-GCM", iv: payload.slice(0, IV_SIZE), tagLength: 128 },
          key,
          payload.slice(IV_SIZE),
        );
        plaintext = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
      } catch {
        reject("INVALID_ENCRYPTED_XML", "xmlTools.errors.authentication");
      }
      parseXml(plaintext);
      return xmlText(plaintext);
    },
    [keyOption],
  ),
} satisfies Record<string, XmlTool>;
