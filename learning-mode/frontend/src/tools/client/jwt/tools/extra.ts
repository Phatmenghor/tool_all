/* Two tools that the Encoding & Decoding family links to JWT Tools: they compose the engines of the JWT and JWS groups. */
import { TextOut } from "../../shared/report";
import { FX_TOKENS } from "../core/fixtures";
import { select, type JwtOption, type JwtTool, type SampleValues } from "../core/spec";
import { decodeTools } from "./decode";
import { jwsTools } from "./jws";

const NOW = "1900000100";
const asObject = (r: unknown): unknown => (r instanceof TextOut ? (JSON.parse(r.text) as unknown) : r);
const merge = (a: JwtOption[], b: readonly JwtOption[]): JwtOption[] => [...a, ...b.filter((o) => !a.some((x) => x.name === o.name))];
const loose = (o: JwtOption): JwtOption => ({ ...o, required: false });

const dec = decodeTools["jwt-decoder"];
const enc = decodeTools["jwt-encoder"];
const hdr = jwsTools["jws-header-inspector"];
const pay = jwsTools["jws-payload-inspector"];

export const extraTools: Record<string, JwtTool> = {
  "jwt-encoder-decoder": {
    nameKh: "កម្មវិធីអ៊ិនកូដ / ឌិកូដ JWT",
    family: "decode",
    overview: [
      "One screen to either build a signed JWT from JSON or decode an existing one. Decoding never verifies the signature.",
      "អេក្រង់តែមួយសម្រាប់បង្កើត JWT ដែលបានចុះហត្ថលេខាពី JSON ឬឌិកូដ JWT ដែលមានស្រាប់។ ការឌិកូដមិនផ្ទៀងផ្ទាត់ហត្ថលេខាទេ។",
    ],
    purpose: ["Switch between encode and decode while debugging a token round trip.", "ប្តូររវាងអ៊ិនកូដ និងឌិកូដពេលដោះស្រាយ token ទៅមក។"],
    whenToUse: [
      "Use it for quick experiments; use the dedicated validator tools to decide whether to trust a token.",
      "ប្រើសម្រាប់ពិសោធន៍រហ័ស ហើយប្រើឧបករណ៍ validator ដើម្បីសម្រេចថាទុកចិត្ត token ឬអត់។",
    ],
    useCase: [
      "Decode a token from a log, edit the claims in the encoder and re-sign it with a test key.",
      "ឌិកូដ token ពីកំណត់ហេតុ កែ claims ក្នុងអ៊ិនកូដឌឺ ហើយចុះហត្ថលេខាឡើងវិញដោយកូនសោសាកល្បង។",
    ],
    options: [
      select("mode", ["decode", "encode"], "decode", {
        label: ["Mode", "របៀប"],
        help: [
          "Decode reads a token; encode builds and signs one from header and payload.",
          "ឌិកូដអាន token ហើយអ៊ិនកូដបង្កើត និងចុះហត្ថលេខាពី header និង payload។",
        ],
      }),
      ...merge(dec.options.map(loose), enc.options.map(loose)),
    ],
    run: (input) => (String(input.options.mode ?? "decode") === "encode" ? enc.run(input) : dec.run(input)),
    samples: [
      { mode: "decode", token: FX_TOKENS.HS256, now: NOW } as SampleValues,
      { mode: "decode", token: FX_TOKENS.RS256, now: NOW } as SampleValues,
    ],
    related: "jwt-validator",
    limits: [
      "Decode is not verification; the encoder signs only with the key you give.",
      "ឌិកូដមិនមែនជាការផ្ទៀងផ្ទាត់ទេ ហើយអ៊ិនកូដឌឺចុះហត្ថលេខាតែដោយកូនសោដែលអ្នកផ្តល់។",
    ],
  },
  "jws-inspector": {
    nameKh: "កម្មវិធីពិនិត្យ JWS",
    family: "jws",
    overview: [
      "Inspect a JWS (compact or JSON serialization): header parameters and payload in one report. Decode only.",
      "ពិនិត្យ JWS (ទម្រង់ចង្អៀត ឬ JSON)៖ ប៉ារ៉ាម៉ែត្រ header និង payload ក្នុងរបាយការណ៍តែមួយ។ ដកស្រង់ប៉ុណ្ណោះ។",
    ],
    purpose: ["See everything a JWS carries without trusting it.", "មើលអ្វីទាំងអស់ដែល JWS ផ្ទុក ដោយមិនទុកចិត្តវា។"],
    whenToUse: [
      "Use it for signed messages that are not JWT claims sets, such as detached or multi-signature JWS.",
      "ប្រើសម្រាប់សារដែលបានចុះហត្ថលេខាដែលមិនមែនជា claims JWT ដូចជា JWS ដាច់ដោយឡែក ឬច្រើនហត្ថលេខា។",
    ],
    useCase: ["Check the crit and b64 header members of a webhook signature.", "ពិនិត្យសមាជិក crit និង b64 នៃហត្ថលេខា webhook។"],
    options: merge(hdr.options.map(loose), pay.options.map(loose)),
    run: async (input) => ({
      verification: { performed: false, notice: "Decoded only: nothing was verified." },
      header: asObject(await hdr.run(input)),
      payload: asObject(await pay.run(input)),
    }),
    samples: [hdr.samples[0], hdr.samples[1]],
    related: "jws-validator",
    limits: ["Decode only: nothing is verified.", "ដកស្រង់ប៉ុណ្ណោះ គ្មានអ្វីត្រូវបានផ្ទៀងផ្ទាត់ទេ។"],
  },
};
