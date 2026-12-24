/* Bounded child, descendant, attribute and text paths for local query profiles. */
import { runtimeT } from "@/i18n/runtime";
import { ClientToolError } from "../../shared/report";
import { unsupportedXml } from "./profile";

const step = String.raw`(?:\.|\*|@?[A-Za-z_][\w.-]*(?::[A-Za-z_][\w.-]*)?|text\(\))(?:\[[1-9]\d{0,3}\])?`;
const pattern = new RegExp(`^(?:/{1,2})?${step}(?:/{1,2}${step}){0,7}$`);

function invalidPath(): never {
  throw new ClientToolError("INVALID_QUERY_PATH", runtimeT("xmlTools.errors.xpath"));
}

export function checkPath(path: string): void {
  if (path.length > 160 || !pattern.test(path)) {
    const call = /([\w:.-]+)\s*\(/.exec(path)?.[1];
    unsupportedXml(call ? `${call}()` : `path ${path.slice(0, 160)}`);
  }
}

/** Uses only XPath path steps and the bounded count operation. */
export function selectPath(doc: Document, context: Node, path: string, resultType: number): XPathResult {
  const count = /^count\((.*)\)$/.exec(path);
  checkPath(count?.[1] ?? path);
  try {
    return doc.evaluate(path, context, (prefix) => doc.documentElement.lookupNamespaceURI(prefix), resultType, null);
  } catch {
    return invalidPath();
  }
}
