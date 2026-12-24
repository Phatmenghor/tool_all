/* Unicode & character encoding tools (35): code point tools, UTF codecs, ASCII, charset converters, BOM and mojibake. */
import type { EncTool } from "../core/spec";
import { bomMojibakeTools } from "./charset-bom";
import { charsetCoreTools } from "./charset";
import { unicodeDetectTools } from "./unicode-detect";
import { unicodeTextTools } from "./unicode-text";
import { unicodeUtfTools } from "./unicode-utf";

export const UNICODE_TOOLS: Record<string, EncTool> = {
  ...unicodeTextTools,
  ...unicodeDetectTools,
  ...unicodeUtfTools,
  ...charsetCoreTools,
  ...bomMojibakeTools,
};
