/* Localized rejection of constructs outside the bounded XML profiles. */
import { runtimeT } from "@/i18n/runtime";
import { ClientToolError } from "../../shared/report";
import { khConstruct } from "./kh";

export function unsupportedXml(construct: string): never {
  throw new ClientToolError(
    "UNSUPPORTED_XML_CONSTRUCT",
    runtimeT("xmlTools.errors.unsupportedConstruct", { construct: khConstruct(construct) }),
  );
}

/** Rejects attributes outside a local schema or stylesheet grammar. */
export function checkProfileAttributes(node: Element, allowed: readonly string[]): void {
  for (const attr of Array.from(node.attributes)) {
    if (attr.namespaceURI !== "http://www.w3.org/2000/xmlns/" && (attr.namespaceURI || !allowed.includes(attr.name))) {
      unsupportedXml(`${node.tagName}/@${attr.name}`);
    }
  }
}
