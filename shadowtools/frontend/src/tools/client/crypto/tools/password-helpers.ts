/* Small re-exports and output formatting for the password tools. */
import { Opts } from "../../shared/opts";
import { formatBytes, type OutEnc } from "../core/bytes";
export { area, bool, inputEnc, num, outputEnc, pass, sel, text, tool, type CTool } from "../core/spec";

export const formatOut = (b: Uint8Array, o: Opts): string =>
  formatBytes(b, o.choice<OutEnc>("outputEncoding", ["hex", "HEX", "base64", "base64url"], "hex"));
