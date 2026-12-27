/* Shared helpers of the parsing tools (parsing.ts and parsing-more.ts). */
import { components, type Comps, type Engine } from "../core/info";
import { O, se, type Opts, type UrlOption } from "../core/kit";
import { maskUrl } from "../core/url-common";

export const INVALID = "(invalid)";
export const ENGINE = se(
  "engine",
  ["whatwg", "rfc3986"],
  "whatwg",
  "Parser: whatwg uses the browser URL engine; rfc3986 splits the text with the RFC 3986 grammar and never rewrites it.",
  "ឧបករណ៍ញែក៖ whatwg ប្រើម៉ាស៊ីន URL របស់កម្មវិធីរុករក; rfc3986 បំបែកអត្ថបទតាមវេយ្យាករណ៍ RFC 3986 ហើយមិនសរសេរវាឡើងវិញទេ។",
);
export const engineOf = (o: Opts): Engine => o.choice("engine", ["whatwg", "rfc3986"], "whatwg");
export const parseOpts: UrlOption[] = [ENGINE, O.assume];
export const comps = (o: Opts, line: string, reveal = o.bool("reveal", false)): Comps | null =>
  components(line, engineOf(o), o.bool("assumeScheme", true), reveal);
export const shown = (o: Opts, line: string): string => (o.bool("reveal", false) ? line : maskUrl(line));
