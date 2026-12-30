/* URL Tools: short link tools. They call the public short link API of Learning Mode; tools that handle a manage token or a password are sensitive (never kept in history). */
import { ClientToolError } from "../../shared/report";
import { inputD, invalid, lines, opt, pick, tool } from "../core/c-kit";
import {
  ShortLinkError,
  checkAlias,
  codeOf,
  createLinks,
  manageDelete,
  manageGet,
  type CreateBody,
  type CreatedLink,
} from "../core/c-shortlink-api";
import { BULK_LIFETIME_HELP } from "../core/fields";
import { out, type Pair, type Sample, type UrlTool } from "../core/spec";

const URL_HELP: Pair = [
  "The address to shorten (http or https, no user name or password).",
  "អាសយដ្ឋានដែលត្រូវបង្រួម (http ឬ https គ្មានឈ្មោះអ្នកប្រើ ឬពាក្យសម្ងាត់)។",
];
const TOKEN_NOTE: Pair = [
  "The manage token is shown once, when the link is created, and cannot be recovered: copy it now. Anyone with it can read the statistics and delete the link. Link preview bots of chat apps can open a short link and count as a click.",
  "manage token ត្រូវបានបង្ហាញម្តង ពេលបង្កើតតំណ ហើយមិនអាចយកមកវិញបានទេ៖ ចម្លងវាឥឡូវ។ អ្នកណាមានវាអាចអានស្ថិតិ និងលុបតំណ។ bot មើលតំណជាមុននៃកម្មវិធីជជែកអាចបើកតំណខ្លី ហើយរាប់ជាការចុច។",
];
const lim = (a: Pair, b: Pair = TOKEN_NOTE): Pair => [`${a[0]} ${b[0]}`.trim(), `${a[1]} ${b[1]}`.trim()];
const ABUSE: Pair = [
  "Limits: 30 new links per hour per client and a daily cap. Private, loopback and internal addresses, other schemes and addresses with credentials are refused.",
  "ដែនកំណត់៖ តំណថ្មី ៣០ ក្នុងមួយម៉ោងក្នុង client និងកំណត់ប្រចាំថ្ងៃ។ អាសយដ្ឋានឯកជន loopback និងខាងក្នុង scheme ផ្សេង និងអាសយដ្ឋានដែលមានព័ត៌មានចូលប្រើត្រូវបានបដិសេធ។",
];

const run = async <T>(f: () => Promise<T>): Promise<T> => {
  try {
    return await f();
  } catch (e) {
    if (e instanceof ShortLinkError) throw new ClientToolError(e.errorCode, e.message);
    throw e;
  }
};

/** The manage token written in the samples. It matches only the local test fixture (scripts/db/shortlink-fixture.sh);
 *  everywhere else the request is refused and the sample shows the steps instead. A sample never deletes. */
const SAMPLE_TOKEN = "token-from-creation";
const sampleHelp = (shows: Pair) =>
  out(
    pick([
      [
        "This is an example. There is no result to show, because the sample link and token are not real.",
        "",
        "To use this tool with your own link:",
        "1. Create a short link with the URL Shortener.",
        "2. Copy its manage token at once: it is shown only once.",
        "3. Paste the short link and the manage token here, then run.",
        "",
        `You will then see: ${shows[0]}.`,
      ].join("\n"),
      [
        "នេះជាឧទាហរណ៍។ គ្មានលទ្ធផលត្រូវបង្ហាញទេ ព្រោះតំណ និង token គំរូមិនមែនជារបស់ពិត។",
        "",
        "ដើម្បីប្រើឧបករណ៍នេះជាមួយតំណរបស់អ្នក៖",
        "១. បង្កើតតំណខ្លីដោយកម្មវិធីបង្រួម URL។",
        "២. ចម្លង manage token របស់វាភ្លាមៗ៖ វាត្រូវបានបង្ហាញតែម្តង។",
        "៣. បិទភ្ជាប់តំណខ្លី និង manage token នៅទីនេះ រួចចុចដំណើរការ។",
        "",
        `បន្ទាប់មកអ្នកនឹងឃើញ៖ ${shows[1]}។`,
      ].join("\n"),
    ]),
    "short-link-example.txt",
  );

/** Manage data of a link; null when the sample token was used and no link answers to it. */
const lookup = async (code: string, token: string) => {
  if (token !== SAMPLE_TOKEN) return run(() => manageGet(code, token));
  try {
    return await manageGet(code, token);
  } catch {
    return null;
  }
};

const shown = (l: CreatedLink) => ({
  url: l.url,
  ok: l.ok,
  shortUrl: l.shortUrl,
  code: l.code,
  expiresAt: l.expiresAt,
  passwordProtected: l.passwordProtected,
  manageToken: l.manageToken,
  error: l.error,
});
const createReport = (res: Awaited<ReturnType<typeof createLinks>>, extra: Record<string, unknown> = {}) => ({
  created: res.created,
  failed: res.failed,
  links: res.links.map(shown),
  ...extra,
  important: pick([
    "Copy the manage token now. It is shown only once and is needed to see statistics or delete the link.",
    "សូមចម្លងថូខឹនសម្រាប់គ្រប់គ្រងតំណឥឡូវនេះ។ វាបង្ហាញតែម្តង ហើយត្រូវការដើម្បីមើលស្ថិតិ ឬលុបតំណ។",
  ]),
});

const minutesOpt = (def: number) =>
  opt(
    "expiresInMinutes",
    "number",
    def === 0 ? BULK_LIFETIME_HELP : ["Lifetime in minutes (1 to 525,600, one year).", "រយៈពេលគិតជានាទី (១ ដល់ ៥២៥ ៦០០ ស្មើមួយឆ្នាំ)។"],
    {
      default: def,
      min: 1,
      max: 525600,
    },
  );
const tokenOpt = opt(
  "manageToken",
  "password",
  ["The manage token you received when the link was created.", "manage token ដែលអ្នកបានទទួលពេលបង្កើតតំណ។"],
  { default: "" },
);
const base = (
  extra: Partial<Parameters<typeof tool>[0]> &
    Pick<Parameters<typeof tool>[0], "kh" | "ov" | "use" | "limit" | "samples" | "related" | "run">,
): UrlTool => tool({ input: true, volatile: true, sensitive: true, refs: ["rfc3986", "rfc9110", "owasp-ssrf"], ...extra });

const S = (o: Record<string, string | number | boolean>): Sample => o;
/** Five random lowercase letters and digits, used by the {rand} placeholder of an alias so samples never claim a fixed alias. */
const randomPart = (): string => {
  const bytes = crypto.getRandomValues(new Uint8Array(5));
  return Array.from(bytes, (b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("");
};
const urlOpts = [inputD(URL_HELP)];

const createTool = (
  kh: string,
  ov: Pair,
  use: Pair,
  limit: Pair,
  related: string[],
  samples: [Sample, Sample],
  options: ReturnType<typeof opt>[],
  build: (o: import("../../shared/opts").Opts, url: string) => CreateBody,
): UrlTool =>
  base({
    kh,
    ov,
    use,
    limit: lim(limit),
    options: [...urlOpts, ...options],
    samples,
    related,
    run: async (o, text) => {
      const url = text.trim();
      if (!url) invalid(pick(["enter an address", "បញ្ចូលអាសយដ្ឋាន URL"]));
      const body = build(o, url);
      return createReport(await run(() => createLinks(body)));
    },
  });

const aliasOpt = opt(
  "alias",
  "text",
  [
    "Alias: a-z, 0-9, _ and -, 3 to 32 characters. Write {rand} to insert 5 random characters.",
    "alias៖ a-z 0-9 _ និង - ពី ៣ ដល់ ៣២ តួ។ សរសេរ {rand} ដើម្បីបញ្ចូលតួចៃដន្យ ៥។",
  ],
  {
    default: "",
  },
);
const pwOpt = opt(
  "password",
  "password",
  [
    "Password of the link (4 to 128 characters). Visitors must type it before they are redirected.",
    "ពាក្យសម្ងាត់នៃតំណ (៤ ដល់ ១២៨ តួ)។ អ្នកទស្សនាត្រូវវាយវាមុន redirect។",
  ],
  { default: "" },
);

export const shortlinkTools: Record<string, UrlTool> = {
  "url-shortener": createTool(
    "កម្មវិធីបង្រួម URL",
    [
      "Creates a short link /s/<code> that redirects to your address, and gives you a manage token.",
      "បង្កើតតំណខ្លី /s/<code> ដែល redirect ទៅអាសយដ្ឋានរបស់អ្នក ហើយផ្តល់ manage token ដល់អ្នក។",
    ],
    ["Use it to share a long address in a message, a print or a QR code.", "ប្រើដើម្បីចែករំលែកអាសយដ្ឋានវែងក្នុងសារ ការបោះពុម្ព ឬ QR code។"],
    ABUSE,
    ["custom-short-url-generator", "short-url-management", "url-shortening-reference"],
    [S({ input: "https://example.com/a/long/path?with=params" }), S({ input: "https://example.org/docs" })],
    [],
    (_o, url) => ({ url }),
  ),
  "custom-short-url-generator": createTool(
    "កម្មវិធីបង្កើត URL ខ្លីផ្ទាល់ខ្លួន",
    [
      "Creates a short link with an alias you choose, such as /s/spring-sale, if the alias is free.",
      "បង្កើតតំណខ្លីជាមួយ alias ដែលអ្នកជ្រើស ដូចជា /s/spring-sale បើ alias នៅទំនេរ។",
    ],
    ["Use it for links that people read aloud or print.", "ប្រើសម្រាប់តំណដែលមនុស្សអានចេញសំឡេង ឬបោះពុម្ព។"],
    [
      "Aliases are first come, first served and cannot be changed later; reserved words are refused. " + ABUSE[0],
      "alias ស្នើមុនបានមុន ហើយមិនអាចប្តូរក្រោយ៖ ពាក្យរក្សាទុកត្រូវបានបដិសេធ។ " + ABUSE[1],
    ],
    ["short-url-alias-validator", "url-shortener", "short-url-management"],
    [S({ input: "https://example.com/sale", alias: "spring-sale-{rand}" }), S({ input: "https://example.org/", alias: "my_docs-{rand}" })],
    [aliasOpt],
    (o, url) => {
      const alias = (o.str("alias", "") ?? "").trim().replace(/\{rand\}/g, randomPart);
      if (!alias) invalid(pick(["enter an alias", "បញ្ចូលឈ្មោះកាត់"]));
      return { url, alias };
    },
  ),
  "temporary-short-url-generator": createTool(
    "កម្មវិធីបង្កើត URL ខ្លីបណ្តោះអាសន្ន",
    ["Creates a short link that stops working after a short time (default one hour).", "បង្កើតតំណខ្លីដែលឈប់ដំណើរការបន្ទាប់ពីពេលខ្លី (លំនាំដើមមួយម៉ោង)។"],
    ["Use it for a link you only need for a meeting or a download.", "ប្រើសម្រាប់តំណដែលអ្នកត្រូវការតែសម្រាប់ការប្រជុំ ឬការទាញយក។"],
    [
      "After the time is over the link answers 410 expired; the data is removed later. " + ABUSE[0],
      "បន្ទាប់ពីពេលអស់ តំណឆ្លើយ 410 ផុតកំណត់៖ ទិន្នន័យត្រូវបានលុបក្រោយ។ " + ABUSE[1],
    ],
    ["expiring-short-url-generator", "short-url-expiration-checker", "url-shortener"],
    [
      S({ input: "https://example.com/download", expiresInMinutes: 60 }),
      S({ input: "https://example.org/meeting", expiresInMinutes: 1440 }),
    ],
    [minutesOpt(60)],
    (o, url) => ({ url, expiresInMinutes: o.int("expiresInMinutes", 60, 1, 525600) }),
  ),
  "expiring-short-url-generator": createTool(
    "កម្មវិធីបង្កើត URL ខ្លីមានកាលបរិច្ឆេទផុតកំណត់",
    [
      "Creates a short link that expires on a date and time you pick (in your local time zone, at most one year ahead).",
      "បង្កើតតំណខ្លីដែលផុតកំណត់នៅកាលបរិច្ឆេទ និងម៉ោងដែលអ្នកជ្រើស (តាមតំបន់ម៉ោងរបស់អ្នក យ៉ាងច្រើនមួយឆ្នាំខាងមុខ)។",
    ],
    ["Use it for a campaign or an event that ends on a known date.", "ប្រើសម្រាប់យុទ្ធនាការ ឬព្រឹត្តិការណ៍ដែលបញ្ចប់នៅកាលបរិច្ឆេទដឹងច្បាស់។"],
    [
      "The server stores the expiry in UTC, rounded to whole minutes from now. " + ABUSE[0],
      "ម៉ាស៊ីនបម្រើរក្សាទុកការផុតកំណត់ជា UTC ដោយបង្គត់ជានាទីពេញពីឥឡូវ។ " + ABUSE[1],
    ],
    ["temporary-short-url-generator", "short-url-expiration-checker", "url-shortener"],
    [S({ input: "https://example.com/event", expiresAt: "+30d" }), S({ input: "https://example.org/offer", expiresAt: "+90d" })],
    [
      opt(
        "expiresAt",
        "text",
        [
          "Expiry date and time, like 2026-12-31T23:59 (your local time), or a number of days from now, like +30d.",
          "កាលបរិច្ឆេទ និងម៉ោងផុតកំណត់ ដូចជា 2026-12-31T23:59 (ម៉ោងក្នុងតំបន់របស់អ្នក) ឬចំនួនថ្ងៃពីឥឡូវ ដូចជា +30d។",
        ],
        { default: "" },
      ),
    ],
    (o, url) => {
      const raw = (o.str("expiresAt", "") ?? "").trim();
      const days = /^\+(\d{1,3})d$/.exec(raw);
      const t = days ? Date.now() + Number(days[1]) * 86_400_000 : Date.parse(raw);
      if (!Number.isFinite(t)) invalid(pick(["enter a date and time like 2026-12-31T23:59", "បញ្ចូលកាលបរិច្ឆេទ និងម៉ោង ដូចជា 2026-12-31T23:59"]));
      const minutes = Math.ceil((t - Date.now()) / 60000);
      if (minutes < 1) invalid(pick(["the expiry must be in the future", "ពេលផុតកំណត់ត្រូវស្ថិតនៅពេលអនាគត"]));
      if (minutes > 525600) invalid(pick(["the expiry can be at most one year ahead", "ពេលផុតកំណត់អាចនៅយ៉ាងយូរមួយឆ្នាំខាងមុខ"]));
      return { url, expiresInMinutes: minutes };
    },
  ),
  "password-protected-short-url-generator": createTool(
    "កម្មវិធីបង្កើត URL ខ្លីមានពាក្យសម្ងាត់",
    ["Creates a short link that asks for a password before it redirects.", "បង្កើតតំណខ្លីដែលសួររកពាក្យសម្ងាត់មុន redirect។"],
    [
      "Use it to share a link with a small group without putting the real address in the message.",
      "ប្រើដើម្បីចែករំលែកតំណជាមួយក្រុមតូចដោយមិនដាក់អាសយដ្ឋានពិតក្នុងសារ។",
    ],
    [
      "The password protects only the short link: anyone who learns the real address can open it directly. Send the password by another channel. After 10 wrong tries for one link the visitor must wait 15 minutes. " +
        ABUSE[0],
      "ពាក្យសម្ងាត់ការពារតែតំណខ្លី៖ អ្នកណាដឹងអាសយដ្ឋានពិតអាចបើកវាដោយផ្ទាល់។ ផ្ញើពាក្យសម្ងាត់តាមបណ្តាញផ្សេង។ បន្ទាប់ពីខុស ១០ ដងសម្រាប់តំណមួយ អ្នកទស្សនាត្រូវរង់ចាំ ១៥ នាទី។ " +
        ABUSE[1],
    ],
    ["url-shortener", "short-url-management", "url-security-reference"],
    [
      S({ input: "https://example.com/private", password: "correct-horse-battery" }),
      S({ input: "https://example.org/team", password: "s3cret-pass" }),
    ],
    [pwOpt],
    (o, url) => {
      const password = o.str("password", "") ?? "";
      if (password.length < 4 || password.length > 128)
        invalid(pick(["the password must be 4 to 128 characters", "ពាក្យសម្ងាត់ត្រូវមានពី ៤ ដល់ ១២៨ តួអក្សរ"]));
      return { url, password };
    },
  ),
  "bulk-url-shortener": base({
    kh: "កម្មវិធីបង្រួម URL ច្រើន",
    ov: [
      "Creates short links for up to 25 addresses in one request; each address succeeds or fails on its own.",
      "បង្កើតតំណខ្លីសម្រាប់អាសយដ្ឋានរហូតដល់ ២៥ ក្នុងសំណើមួយ៖ អាសយដ្ឋាននីមួយៗជោគជ័យ ឬបរាជ័យដាច់ដោយឡែក។",
    ],
    use: ["Use it to prepare the links of a mailing or a printed list.", "ប្រើដើម្បីរៀបចំតំណនៃការផ្ញើសំបុត្រ ឬបញ្ជីបោះពុម្ព។"],
    limit: lim([
      "At most 25 addresses per request. The manage tokens appear only in this result: copy them all. " + ABUSE[0],
      "យ៉ាងច្រើន ២៥ អាសយដ្ឋានក្នុងសំណើមួយ។ manage token លេចឡើងតែក្នុងលទ្ធផលនេះ៖ ចម្លងទាំងអស់។ " + ABUSE[1],
    ]),
    options: [inputD(["One address per line, at most 25.", "អាសយដ្ឋានមួយក្នុងមួយបន្ទាត់ យ៉ាងច្រើន ២៥។"]), minutesOpt(0)],
    samples: [
      S({ input: "https://example.com/a\nhttps://example.org/b" }),
      S({ input: "https://example.com/c\nnot a url", expiresInMinutes: 60 }),
    ],
    related: ["url-shortener", "short-url-management", "short-url-click-analytics"],
    run: async (o, text) => {
      const urls = lines(text, 25);
      const m = o.int("expiresInMinutes", 0, 0, 525600);
      return createReport(await run(() => createLinks({ urls, ...(m > 0 ? { expiresInMinutes: m } : {}) })));
    },
  }),
  "short-url-alias-validator": base({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ Alias នៃ URL ខ្លី",
    ov: [
      "Checks whether an alias is well formed and still free, and says if it is invalid, reserved or taken.",
      "ពិនិត្យថា alias មានទម្រង់ត្រឹមត្រូវ និងនៅទំនេរ ហើយប្រាប់ថាវាមិនត្រឹមត្រូវ ត្រូវបានរក្សាទុក ឬត្រូវបានយក។",
    ],
    use: ["Use it before you print or announce a custom link.", "ប្រើមុនបោះពុម្ព ឬប្រកាសតំណផ្ទាល់ខ្លួន។"],
    limit: lim(
      [
        "Free now does not mean free later: someone else can take the alias before you create the link. The check does not create anything and is not secret.",
        "ទំនេរឥឡូវមិនមែនមានន័យថាទំនេរក្រោយទេ៖ អ្នកផ្សេងអាចយក alias មុនអ្នកបង្កើតតំណ។ ការពិនិត្យមិនបង្កើតអ្វីទេ ហើយមិនមែនសម្ងាត់ទេ។",
      ],
      ["", ""],
    ),
    sensitive: false,
    options: [inputD(["The alias to check.", "alias ដែលត្រូវពិនិត្យ។"])],
    samples: [S({ input: "spring-sale" }), S({ input: "admin" })],
    related: ["custom-short-url-generator", "url-shortener", "short-url-management"],
    run: async (_o, text) => {
      const alias = text.trim();
      if (!alias) invalid(pick(["enter an alias", "បញ្ចូលឈ្មោះកាត់"]));
      const local = /^[a-z0-9_-]{3,32}$/.test(alias);
      const r = await run(() => checkAlias(alias));
      return {
        alias: r.alias,
        available: r.available,
        reason: r.reason,
        wellFormed: local,
        meaning: r.available
          ? "free: you can use it"
          : r.reason === "INVALID"
            ? "not valid: use a-z, 0-9, _ and -, 3 to 32 characters (lower case)"
            : r.reason === "RESERVED"
              ? "reserved by the service"
              : "already taken",
      };
    },
  }),
  "short-url-management": base({
    kh: "កម្មវិធីគ្រប់គ្រង URL ខ្លី",
    ov: [
      "Shows the details of a short link you created (destination, created, expiry, password flag, clicks) and can delete it. You need its manage token.",
      "បង្ហាញព័ត៌មានលម្អិតនៃតំណខ្លីដែលអ្នកបានបង្កើត (គោលដៅ ពេលបង្កើត ការផុតកំណត់ ទង់ពាក្យសម្ងាត់ ការចុច) ហើយអាចលុបវា។ អ្នកត្រូវការ manage token របស់វា។",
    ],
    use: ["Use it to check or remove a link you no longer want.", "ប្រើដើម្បីពិនិត្យ ឬលុបតំណដែលអ្នកលែងចង់បាន។"],
    limit: lim(
      [
        "Deleting cannot be undone, so it only runs when 'Delete the link' and 'I confirm the delete' are both on. The token is sent only in a request header, never in the address, and is not kept in history.",
        "ការលុបមិនអាចបកក្រោយបានទេ ដូច្នេះវាដំណើរការតែពេល 'លុបតំណ' និង 'ខ្ញុំបញ្ជាក់ការលុប' បើកទាំងពីរ។ token ត្រូវបានផ្ញើតែក្នុង header សំណើ មិនដែលក្នុងអាសយដ្ឋាន ហើយមិនត្រូវបានរក្សាក្នុងប្រវត្តិទេ។",
      ],
      ["", ""],
    ),
    options: [
      inputD(["The short link or its code.", "តំណខ្លី ឬកូដរបស់វា។"]),
      tokenOpt,
      opt("delete", "boolean", ["Delete the link (irreversible).", "លុបតំណ (មិនអាចបកក្រោយ)។"], { default: false }),
      opt("confirmDelete", "boolean", ["I confirm that the link must be deleted for good.", "ខ្ញុំបញ្ជាក់ថាតំណត្រូវតែលុបជាអចិន្ត្រៃយ៍។"], {
        default: false,
      }),
    ],
    samples: [
      S({ input: "https://shadowtools.example/s/aB3xY9", manageToken: "token-from-creation" }),
      S({ input: "aB3xY9", manageToken: "token-from-creation" }),
    ],
    related: ["short-url-click-analytics", "short-url-expiration-checker", "url-shortener"],
    run: async (o, text) => {
      const code = codeOf(text);
      const token = o.str("manageToken", "") ?? "";
      if (!code) invalid(pick(["enter a short link or its code", "បញ្ចូលតំណខ្លី ឬកូដរបស់វា"]));
      if (!token) invalid(pick(["enter the manage token", "បញ្ចូលថូខឹនសម្រាប់គ្រប់គ្រងតំណ"]));
      const help = () =>
        sampleHelp([
          "the destination, creation time, expiry, password flag and click counts, and you can delete the link",
          "គោលដៅ ពេលបង្កើត ការផុតកំណត់ ទង់ពាក្យសម្ងាត់ ចំនួនចុច ហើយអ្នកអាចលុបតំណ",
        ]);
      if (o.bool("delete", false)) {
        if (token === SAMPLE_TOKEN) return help();
        if (!o.bool("confirmDelete", false))
          invalid(pick(["confirm permanent deletion before deleting the link", "ដើម្បីលុបតំណ សូមបើក «បញ្ជាក់ការលុបជាអចិន្ត្រៃយ៍»"]));
        const r = await run(() => manageDelete(code as string, token));
        return { code: r.code, deleted: r.deleted, note: pick(["The link has been permanently deleted.", "តំណត្រូវបានលុបជាអចិន្ត្រៃយ៍។"]) };
      }
      const m = await lookup(code as string, token);
      if (!m) return help();
      return {
        code: m.code,
        shortUrl: m.shortUrl,
        destination: m.url,
        createdAt: m.createdAt,
        expiresAt: m.expiresAt,
        expired: m.expired,
        passwordProtected: m.passwordProtected,
        totalClicks: m.totalClicks,
        clicksLast30Days: m.clicksLast30Days,
      };
    },
  }),
  "short-url-click-analytics": base({
    kh: "កម្មវិធីវិភាគការចុច URL ខ្លី",
    ov: ["Shows the number of clicks of a short link: total, last 30 days and per day.", "បង្ហាញចំនួនការចុចនៃតំណខ្លី៖ សរុប ៣០ ថ្ងៃចុងក្រោយ និងតាមថ្ងៃ។"],
    use: ["Use it to see whether a campaign link is used.", "ប្រើដើម្បីមើលថាតំណយុទ្ធនាការត្រូវបានប្រើឬអត់។"],
    limit: lim(
      [
        "Only counts are kept: no IP address, country or device. A click is counted when the link is resolved, so link-preview bots and security scanners also add clicks. You need the manage token.",
        "រក្សាទុកតែចំនួន៖ គ្មាន IP ប្រទេស ឬឧបករណ៍។ ការចុចត្រូវបានរាប់ពេលតំណត្រូវបាន resolve ដូច្នេះ bot មើលជាមុន និងឧបករណ៍ស្កែនសុវត្ថិភាពក៏បន្ថែមការចុចដែរ។ អ្នកត្រូវការ manage token។",
      ],
      ["", ""],
    ),
    options: [inputD(["The short link or its code.", "តំណខ្លី ឬកូដរបស់វា។"]), tokenOpt],
    samples: [
      S({ input: "aB3xY9", manageToken: "token-from-creation" }),
      S({ input: "https://shadowtools.example/s/aB3xY9", manageToken: "token-from-creation" }),
    ],
    related: ["short-url-management", "url-shortener", "utm-parameter-reference"],
    run: async (o, text) => {
      const code = codeOf(text);
      const token = o.str("manageToken", "") ?? "";
      if (!code) invalid(pick(["enter a short link or its code", "បញ្ចូលតំណខ្លី ឬកូដរបស់វា"]));
      if (!token) invalid(pick(["enter the manage token", "បញ្ចូលថូខឹនសម្រាប់គ្រប់គ្រងតំណ"]));
      const m = await lookup(code as string, token);
      if (!m)
        return sampleHelp([
          "total clicks, clicks of the last 30 days, the busiest day and clicks per day",
          "ចុចសរុប ចុចក្នុង ៣០ ថ្ងៃចុងក្រោយ ថ្ងៃដែលចុចច្រើនបំផុត និងចុចតាមថ្ងៃ",
        ]);
      const best = m.daily.reduce((a, b) => (b.count > a.count ? b : a), { day: "", count: 0 });
      return {
        code: m.code,
        totalClicks: m.totalClicks,
        clicksLast30Days: m.clicksLast30Days,
        busiestDay: best.count ? best : null,
        daily: m.daily.map((d) => `${d.day}: ${d.count}`),
        note: pick(["Counts include link-preview bots and scanners.", "ចំនួនចុចរួមបញ្ចូលកម្មវិធីមើលតំណជាមុន និងកម្មវិធីស្កែន។"]),
      };
    },
  }),
  "short-url-expiration-checker": base({
    kh: "កម្មវិធីពិនិត្យការផុតកំណត់នៃ URL ខ្លី",
    ov: [
      "Says when a short link expires, whether it already has, and how much time is left.",
      "ប្រាប់ថាតំណខ្លីផុតកំណត់ពេលណា ថាតើវាផុតរួចហើយឬនៅ និងមានពេលនៅសល់ប៉ុន្មាន។",
    ],
    use: ["Use it to renew campaign links before they stop working.", "ប្រើដើម្បីបន្តតំណយុទ្ធនាការមុនវាឈប់ដំណើរការ។"],
    limit: lim(
      [
        "The check reads the link through the manage endpoint, so it does not count as a click, but it needs the manage token. Without the token the expiry cannot be read without opening the link.",
        "ការពិនិត្យអានតំណតាម manage endpoint ដូច្នេះវាមិនរាប់ជាការចុចទេ ប៉ុន្តែត្រូវការ manage token។ បើគ្មាន token ការផុតកំណត់មិនអាចអានបានដោយមិនបើកតំណទេ។",
      ],
      ["", ""],
    ),
    options: [inputD(["The short link or its code.", "តំណខ្លី ឬកូដរបស់វា។"]), tokenOpt],
    samples: [
      S({ input: "aB3xY9", manageToken: "token-from-creation" }),
      S({ input: "https://shadowtools.example/s/aB3xY9", manageToken: "token-from-creation" }),
    ],
    related: ["temporary-short-url-generator", "expiring-short-url-generator", "short-url-management"],
    run: async (o, text) => {
      const code = codeOf(text);
      const token = o.str("manageToken", "") ?? "";
      if (!code) invalid(pick(["enter a short link or its code", "បញ្ចូលតំណខ្លី ឬកូដរបស់វា"]));
      if (!token) invalid(pick(["enter the manage token", "បញ្ចូលថូខឹនសម្រាប់គ្រប់គ្រងតំណ"]));
      const m = await lookup(code as string, token);
      if (!m)
        return sampleHelp([
          "the expiry date, whether the link has expired and how much time is left",
          "កាលបរិច្ឆេទផុតកំណត់ ថាតើតំណផុតកំណត់ហើយឬនៅ និងពេលនៅសល់",
        ]);
      const left = m.expiresAt ? Date.parse(m.expiresAt) - Date.now() : null;
      return {
        code: m.code,
        expiresAt: m.expiresAt,
        neverExpires: m.expiresAt === null,
        expired: m.expired,
        timeLeft:
          left === null
            ? null
            : left <= 0
              ? "expired"
              : `${Math.floor(left / 86_400_000)} days ${Math.floor((left % 86_400_000) / 3_600_000)} hours ${Math.floor((left % 3_600_000) / 60_000)} minutes`,
        passwordProtected: m.passwordProtected,
      };
    },
  }),
};
