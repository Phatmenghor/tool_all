/* Option definitions (with bilingual descriptions) shared by the distributed ID tools. */
import { LIMITS } from "../errors";
import { countOpt, sel, type IdOption, type Pair } from "../spec";
import { HASHIDS_ALPHABET } from "./hashids";

const o = (name: string, type: IdOption["type"], desc: Pair, extra: Partial<IdOption> = {}): IdOption => ({ name, type, desc, ...extra });

export const countO = countOpt(1);
export const tsMs = (max = 2 ** 53 - 1): IdOption => ({ name: "timestamp", type: "number", min: 0, max });
export const lowercaseO = o("lowercase", "boolean", ["Write the value in lower case.", "សរសេរតម្លៃជាអក្សរតូច។"], { default: false });
export const nodeO = (name: string, max: number, def = 0): IdOption =>
  o(
    name,
    "number",
    ["Node number written into the ID (must be unique per generator).", "លេខ node ដែលសរសេរក្នុងលេខសម្គាល់ (ត្រូវតែមិនស្ទួនក្នុងមួយម៉ាស៊ីនបង្កើត)។"],
    { default: def, min: 0, max },
  );
export const layoutO = (values: readonly string[], def: string): IdOption => ({
  ...sel("layout", values, def),
  desc: ["Bit layout and epoch preset.", "ទម្រង់ប៊ីត និង epoch ដែលកំណត់ជាមុន។"],
});
export const epochO = o(
  "epoch",
  "number",
  [
    "Custom epoch in Unix milliseconds (used by the custom layout; empty keeps the preset).",
    "Epoch ផ្ទាល់ខ្លួនជាមីលីវិនាទី Unix (ប្រើដោយទម្រង់ custom; ទទេរក្សា preset)។",
  ],
  { min: 0 },
);
export const dcBitsO = o(
  "datacenterBits",
  "number",
  ["Bits of the datacenter field (custom layout).", "ប៊ីតនៃវាល datacenter (ទម្រង់ custom)។"],
  { default: 5, min: 0, max: 20 },
);
export const workerBitsO = o("workerBits", "number", ["Bits of the worker field (custom layout).", "ប៊ីតនៃវាល worker (ទម្រង់ custom)។"], {
  default: 5,
  min: 0,
  max: 20,
});
export const seqBitsO = o("sequenceBits", "number", ["Bits of the sequence field (custom layout).", "ប៊ីតនៃវាលលំដាប់ (ទម្រង់ custom)។"], {
  default: 12,
  min: 0,
  max: 24,
});
export const flakeCustomOpts: IdOption[] = [epochO, dcBitsO, workerBitsO, seqBitsO];
export const modeO = (values: readonly string[], def: string): IdOption => ({
  ...sel("mode", values, def),
  desc: ["What to do with the input.", "អ្វីដែលត្រូវធ្វើជាមួយទិន្នន័យបញ្ចូល។"],
});
export const saltO = o(
  "salt",
  "text",
  [
    "Secret-looking text that changes the mapping. It is obfuscation, not encryption.",
    "អត្ថបទដែលផ្លាស់ប្តូរការផ្គូផ្គង។ ជាការបំបាំងរូប មិនមែនការអ៊ិនគ្រីបទេ។",
  ],
  { default: "" },
);
export const minLengthO = o("minLength", "number", ["Minimum length of the encoded ID.", "ប្រវែងអប្បបរមានៃលេខសម្គាល់ដែលបានអ៊ិនកូដ។"], {
  default: 0,
  min: 0,
  max: 255,
});
export const hashAlphabetO = o(
  "alphabet",
  "text",
  ["Alphabet of at least 16 unique characters without spaces.", "អក្ខរក្រមយ៉ាងតិច ១៦ តួមិនស្ទួន គ្មានចន្លោះ។"],
  { default: HASHIDS_ALPHABET },
);
export const numbersInputO = o(
  "input",
  "textarea",
  [
    "Numbers to encode, or IDs to decode, one line each (numbers separated by commas or spaces).",
    "លេខដែលត្រូវអ៊ិនកូដ ឬលេខសម្គាល់ដែលត្រូវឌិកូដ មួយបន្ទាត់ក្នុងមួយធាតុ (លេខខណ្ឌដោយក្បៀស ឬចន្លោះ)។",
  ],
  { required: true },
);
export const expectLengthO = o(
  "expectedLength",
  "number",
  ["Required length (empty accepts the standard length).", "ប្រវែងដែលតម្រូវ (ទទេទទួលយកប្រវែងស្តង់ដារ)។"],
  { min: 1, max: 1024 },
);
export const maxLines = LIMITS.maxItems;
