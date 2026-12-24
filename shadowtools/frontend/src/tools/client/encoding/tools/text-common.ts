/* Helpers shared by the text-alternative tool files. */
import { fail } from "../core/errors";
import { sel } from "../core/spec";

export const MODES = ["encode", "decode"] as const;
export const UNKNOWN = ["error", "skip", "keep"] as const;
export const stats = (input: string, out: string, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  inputChars: input.length,
  outputChars: out.length,
  ...extra,
});
export const unknownOpt = (): ReturnType<typeof sel> =>
  sel("unknown", UNKNOWN, "error", [
    "What to do with a character or token that has no code: stop with an error, skip it, or keep it unchanged.",
    "អ្វីដែលត្រូវធ្វើជាមួយតួ ឬ token ដែលគ្មានកូដ៖ បញ្ឈប់ដោយមានកំហុស រំលង ឬទុកដដែល។",
  ]);

export function unknownChar(kind: string, ch: string, pos: number): never {
  return fail(
    "UNKNOWN_CHAR",
    [
      "No {kind} code for {char} (position {pos}). Choose skip or keep to ignore such characters.",
      "គ្មានកូដ {kind} សម្រាប់ {char} (ទីតាំង {pos})។ ជ្រើស skip ឬ keep ដើម្បីមិនអើពើតួបែបនេះ។",
    ],
    { kind, char: JSON.stringify(ch), pos },
  );
}
