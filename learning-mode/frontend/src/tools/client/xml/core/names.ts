/* XML name validation for generated element and attribute names. */
import { runtimeT } from "@/i18n/runtime";
import { ClientToolError } from "../../shared/report";

const start =
  "A-Z_a-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C-\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD\\u{10000}-\\u{EFFFF}";
const token = `[${start}][${start}0-9.\\u002D\\u00B7\\u0300-\\u036F\\u203F-\\u2040]*`;
const ncName = new RegExp(`^${token}$`, "u");
const qName = new RegExp(`^${token}(?::${token})?$`, "u");

/** Checks an XML name before emitting it into markup. */
export function xmlName(name: string, qualified = false): string {
  if (!(qualified ? qName : ncName).test(name)) throw new ClientToolError("INVALID_OPTION", runtimeT("xmlTools.errors.name"));
  return name;
}
