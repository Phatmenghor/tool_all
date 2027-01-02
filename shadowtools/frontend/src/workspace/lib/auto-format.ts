/* Pasted and sample JSON is indented for reading. Only the spacing between tokens changes: parsing and re-printing would
 * round long numbers and drop repeated keys. */

/** Tools whose result depends on the exact characters typed keep the input as it is. */
const KEEPS_LAYOUT = /minif|compact|compress|escape|stringif|size|hash|checksum|hmac|base64|encod|sign|jwt|byte|diff/;

export const keepsLayout = (slug: string): boolean => KEEPS_LAYOUT.test(slug);

const STRING_OR_SPACE = /("(?:\\.|[^"\\])*")|\s+/g;
const TOKEN = /"(?:\\.|[^"\\])*"|[{}[\],:]|[^{}[\],:"]+/g;

/** The indented form of a complete JSON object or array; anything else comes back unchanged. */
export function formatJsonText(text: string): string {
  if (!/^\s*[{[]/.test(text)) return text;
  try {
    JSON.parse(text);
  } catch {
    return text;
  }
  const tokens = text.replace(STRING_OR_SPACE, (_, string: string | undefined) => string ?? "").match(TOKEN) ?? [];
  let out = "";
  let depth = 0;
  const line = () => "\n" + "  ".repeat(depth);
  tokens.forEach((token, i) => {
    if (token === "{" || token === "[") {
      out += token;
      depth++;
      if (tokens[i + 1] !== "}" && tokens[i + 1] !== "]") out += line();
    } else if (token === "}" || token === "]") {
      depth--;
      if (tokens[i - 1] !== "{" && tokens[i - 1] !== "[") out += line();
      out += token;
    } else if (token === ",") out += token + line();
    else if (token === ":") out += ": ";
    else out += token;
  });
  return out;
}

/** A JSON object or array on one line, keeping its numbers and keys exactly; anything else comes back unchanged. */
export function compactJsonText(text: string): string {
  return /^\s*[{[]/.test(text) ? compact(text) : text;
}

const compact = (text: string): string => {
  try {
    JSON.parse(text);
  } catch {
    return text;
  }
  return text.replace(STRING_OR_SPACE, (_, string: string | undefined) => string ?? "");
};

/** Text as a tool's example shows it. */
export const showJson = (slug: string, text: string): string => (keepsLayout(slug) ? text : formatJsonText(text));
