/* Engine error messages (EN + KH). `fail(key)` throws a ClientToolError whose text follows the page language; the same table is exported to the i18n parts by scripts/export-crypto-i18n.mjs. */
import { runtimeT } from "@/i18n/runtime";
import { ClientToolError } from "../../shared/report";

export const ERR: Record<string, readonly [en: string, kh: string]> = {
  inputRequired: ["Enter the input to process.", "សូមបញ្ចូលទិន្នន័យដែលត្រូវដំណើរការ។"],
  fieldRequired: ["{{field}} is required.", "ត្រូវការ {{field}}។"],
  badHex: [
    "{{field}} is not valid hexadecimal (even number of 0-9 a-f digits).",
    "{{field}} មិនមែនជាលេខ hexadecimal ត្រឹមត្រូវទេ (ខ្ទង់គូ 0-9 a-f)។",
  ],
  badBase64: ["{{field}} is not valid Base64.", "{{field}} មិនមែនជា Base64 ត្រឹមត្រូវទេ។"],
  badLength: ["{{field}} must be {{expected}} bytes but is {{got}}.", "{{field}} ត្រូវមានប៊ៃ {{expected}} ប៉ុន្តែមាន {{got}}។"],
  badChoice: ["{{field}} must be one of: {{choices}}.", "{{field}} ត្រូវតែជាមួយក្នុងចំណោម៖ {{choices}}។"],
  badNumber: ["{{field}} must be a number between {{min}} and {{max}}.", "{{field}} ត្រូវតែជាលេខចន្លោះ {{min}} និង {{max}}។"],
  tooLarge: ["Input is larger than the {{limit}} limit of the browser engine.", "ទិន្នន័យធំជាងកម្រិតកំណត់ {{limit}} នៃម៉ាស៊ីនក្នុងកម្មវិធីរុករក។"],
  authFailed: [
    "Authentication failed: wrong key, nonce or tag, or the data was modified. Nothing was decrypted.",
    "ការផ្ទៀងផ្ទាត់បរាជ័យ៖ កូនសោ nonce ឬ tag ខុស ឬទិន្នន័យត្រូវបានកែប្រែ។ មិនមានអ្វីត្រូវបានឌិគ្រីបទេ។",
  ],
  badPadding: [
    "Invalid padding: wrong key/IV, wrong mode or corrupted ciphertext.",
    "padding មិនត្រឹមត្រូវ៖ កូនសោ/IV ខុស មុខងារខុស ឬ ciphertext ខូច។",
  ],
  badBlock: ["Ciphertext length must be a multiple of {{size}} bytes.", "ប្រវែង ciphertext ត្រូវតែជាពហុគុណនៃ {{size}} ប៊ៃ។"],
  unsupported: ["{{what}} is not supported by the browser engines of this tool.", "{{what}} មិនត្រូវបានគាំទ្រដោយម៉ាស៊ីនរបស់ឧបករណ៍នេះក្នុងកម្មវិធីរុករកទេ។"],
  badKey: ["The key could not be read: {{reason}}", "មិនអាចអានកូនសោបានទេ៖ {{reason}}"],
  badPem: ["Expected a PEM block ({{what}}).", "រំពឹងថាមាន PEM block ({{what}})។"],
  badJson: ["The input is not valid JSON: {{reason}}", "ទិន្នន័យមិនមែនជា JSON ត្រឹមត្រូវទេ៖ {{reason}}"],
  badFormat: ["Unrecognized or malformed {{what}}: {{reason}}", "{{what}} មិនស្គាល់ ឬខុសទម្រង់៖ {{reason}}"],
  verifyFailed: ["Verification failed.", "ការផ្ទៀងផ្ទាត់បរាជ័យ។"],
  weakParam: ["{{what}} is refused: {{reason}}", "{{what}} ត្រូវបានបដិសេធ៖ {{reason}}"],
  needFile: ["Choose a file first.", "សូមជ្រើសរើសឯកសារជាមុនសិន។"],
  needFiles: ["Choose at least {{min}} file(s).", "សូមជ្រើសរើសឯកសារយ៉ាងតិច {{min}}។"],
  tooManyIterations: [
    "The cost parameters exceed the browser safety cap ({{limit}}).",
    "ប៉ារ៉ាម៉ែត្រថ្លៃដើមលើសកម្រិតសុវត្ថិភាពរបស់កម្មវិធីរុករក ({{limit}})។",
  ],
  engineMissing: ["{{what}} needs a capability this browser does not provide.", "{{what}} ត្រូវការសមត្ថភាពដែលកម្មវិធីរុករកនេះមិនមាន។"],
  noTime: ["Time value is invalid. Use ISO 8601 or Unix seconds.", "តម្លៃពេលវេលាមិនត្រឹមត្រូវ។ ប្រើ ISO 8601 ឬវិនាទី Unix។"],
  badSecret: ["The secret is not valid Base32.", "សម្ងាត់មិនមែនជា Base32 ត្រឹមត្រូវទេ។"],
};

export type ErrKey = keyof typeof ERR;
export type ErrParams = Record<string, string | number>;

/** Throws a user-facing error in the page language. */
export function fail(key: ErrKey, params?: ErrParams, code = "INVALID_INPUT"): never {
  const path = `cryptoTools.errors.${key}`;
  let message = runtimeT(path, params);
  // A key missing from the i18n parts must never reach the user; this table is the source those parts are exported from.
  if (message === path) {
    const km = typeof document !== "undefined" && document.documentElement.lang === "km";
    message = ERR[key][km ? 1 : 0].replace(/\{\{(\w+)\}\}/g, (all, name: string) => String(params?.[name] ?? all));
  }
  throw new ClientToolError(code, message);
}
