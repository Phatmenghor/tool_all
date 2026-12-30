/* Personal Data Generators: fictional people, names in five locales, usernames, profiles, families and emergency contacts. */
import { rowGenerator } from "../core/rows";
import { parseFields, sel, startRun, emit, type DgOption } from "../core/spec";
import { fieldList, list, records, type Body } from "./build";
import { DAY, isoDate } from "../core/fields";

const genderOpt: DgOption = sel("gender", ["any", "male", "female"], "any");
const forced = (o: { str(n: string, d?: string | null): string | null }) => {
  const g = o.str("gender", "any");
  return g === "male" || g === "female" ? { gender: g } : {};
};
const nameRecords = (fields: string, loc: "en" | "kh" | "zh" | "ja" | "ko", what: [string, string]): Body =>
  records({
    fields,
    forceLoc: loc,
    fixed: false,
    extra: [genderOpt],
    init: forced,
    what,
    related: [],
    refs: ["faker"],
    name: "names",
    synthetic: true,
  });

/** A birth date on which someone is exactly `age` years old at `at`: the age-th anniversary or up to a year earlier. */
function birthDate(at: number, age: number, daysBefore: number): number {
  const d = new Date(at);
  d.setUTCFullYear(d.getUTCFullYear() - age);
  return d.getTime() - daysBefore * DAY;
}

export const personalTools: Record<string, Body> = {
  "fake-person-generator": records({
    fields: "id,fullName,gender,dob,age,nationality,occupation,email,phone,address",
    what: ["fictional people", "មនុស្សប្រឌិត"],
    related: ["fake-profile-generator", "full-name-generator", "fake-user-generator"],
    extra: [genderOpt],
    init: forced,
    name: "people",
    synthetic: true,
  }),
  "fake-user-generator": records({
    fields:
      "id:uuid,username,email,fullName,avatarUrl,role:pick(user;admin;editor;viewer),status:pick(active;inactive;pending),createdAt:datetime",
    what: ["fake application users", "អ្នកប្រើកម្មវិធីក្លែងក្លាយ"],
    related: ["username-generator", "fake-profile-generator", "mock-user-session-generator"],
    name: "users",
  }),
  "fake-customer-generator": records({
    fields: "customerId:seq(1001),fullName,email,phone,address,city,country,joined:pastDate(1000),tier:pick(bronze;silver;gold)",
    what: ["fake customers", "អតិថិជនក្លែងក្លាយ"],
    related: ["crm-test-data-generator", "fake-person-generator", "synthetic-bank-customer-generator"],
    name: "customers",
  }),
  "fake-profile-generator": records({
    fields: "id,username,fullName,nickname,avatarUrl,bio,occupation,city,website:url,joined:pastDate(1500)",
    what: ["fake profiles", "ប្រវត្តិរូបក្លែងក្លាយ"],
    related: ["biography-generator", "avatar-generator", "fake-person-generator"],
    name: "profiles",
  }),
  "first-name-generator": nameRecords("firstName,gender", "en", ["first names", "ឈ្មោះដំបូង"]),
  "last-name-generator": nameRecords("lastName", "en", ["last names", "នាមត្រកូល"]),
  "full-name-generator": records({
    fields: "fullName,fullNameLatin,gender",
    what: ["full names", "ឈ្មោះពេញ"],
    related: ["first-name-generator", "last-name-generator", "khmer-name-generator"],
    extra: [genderOpt],
    init: forced,
    name: "names",
    synthetic: true,
  }),
  "middle-name-generator": nameRecords("middleName", "en", ["middle names", "ឈ្មោះកណ្តាល"]),
  "khmer-name-generator": nameRecords("fullName,fullNameLatin,gender", "kh", ["Khmer names", "ឈ្មោះខ្មែរ"]),
  "english-name-generator": nameRecords("fullName,gender", "en", ["English names", "ឈ្មោះអង់គ្លេស"]),
  "chinese-name-generator": nameRecords("fullName,fullNameLatin,gender", "zh", ["Chinese names", "ឈ្មោះចិន"]),
  "japanese-name-generator": nameRecords("fullName,fullNameLatin,gender", "ja", ["Japanese names", "ឈ្មោះជប៉ុន"]),
  "korean-name-generator": nameRecords("fullName,fullNameLatin,gender", "ko", ["Korean names", "ឈ្មោះកូរ៉េ"]),
  "username-generator": fieldList("username", {
    what: ["usernames", "ឈ្មោះអ្នកប្រើ"],
    related: ["nickname-generator", "fake-user-generator", "random-slug-generator"],
    name: "usernames",
  }),
  "nickname-generator": fieldList("nickname", {
    what: ["nicknames", "ឈ្មោះហៅក្រៅ"],
    related: ["username-generator", "fake-profile-generator", "random-word-generator"],
    name: "nicknames",
  }),
  "gender-generator": list({
    extra: [{ name: "maleShare", type: "number", default: 50, min: 0, max: 100 }],
    what: ["genders", "ភេទ"],
    gen: (run) => (run.rng.bool(run.o.num("maleShare", 50, 0, 100) / 100) ? "male" : "female"),
    related: ["fake-person-generator", "age-generator", "nationality-generator"],
    samples: [
      { count: 6, seed: "demo" },
      { count: 6, seed: "skew", maleShare: 80, format: "json" },
    ],
    name: "genders",
  }),
  "age-generator": list({
    extra: [
      { name: "min", type: "number", default: 18 },
      { name: "max", type: "number", default: 80 },
      sel("distribution", ["uniform", "normal"], "uniform"),
    ],
    what: ["ages", "អាយុ"],
    gen: (run) => {
      const [lo, hi] = [run.o.int("min", 18), run.o.int("max", 80)];
      if (lo > hi) return lo;
      if (run.o.str("distribution", "uniform") === "normal")
        return Math.min(hi, Math.max(lo, Math.round((lo + hi) / 2 + (run.rng.normal() * (hi - lo)) / 6)));
      return run.rng.int(lo, hi);
    },
    related: ["date-of-birth-generator", "fake-person-generator", "normal-distribution-generator"],
    samples: [
      { count: 6, seed: "demo", min: 18, max: 80 },
      { count: 6, seed: "adults", min: 25, max: 45, distribution: "normal" },
    ],
    name: "ages",
  }),
  "date-of-birth-generator": records({
    fields: "dob,age",
    what: ["dates of birth", "ថ្ងៃខែឆ្នាំកំណើត"],
    related: ["age-generator", "fake-person-generator", "random-date-generator"],
    name: "birthdates",
    synthetic: true,
  }),
  "nationality-generator": fieldList("nationality", {
    what: ["nationalities", "សញ្ជាតិ"],
    related: ["country-generator", "fake-person-generator", "gender-generator"],
    name: "nationalities",
  }),
  "occupation-generator": fieldList("occupation", {
    what: ["occupations", "មុខរបរ"],
    related: ["job-title-generator", "fake-person-generator", "job-position-generator"],
    name: "occupations",
  }),
  "job-title-generator": fieldList("jobTitle", {
    what: ["job titles", "ឋានៈការងារ"],
    related: ["occupation-generator", "job-position-generator", "employee-generator"],
    name: "job-titles",
  }),
  "biography-generator": fieldList("bio", {
    what: ["short biographies", "ជីវប្រវត្តិខ្លី"],
    related: ["fake-profile-generator", "random-description-generator", "fake-person-generator"],
    name: "biographies",
  }),
  "family-profile-generator": {
    options: [
      { name: "count", type: "number", default: 3, min: 1, max: 2000 },
      { name: "seed", type: "text", default: "" },
      sel("locale", ["en", "kh", "zh", "ja", "ko"], "en"),
      { name: "children", type: "number", default: 2, min: 0, max: 8 },
      sel("format", ["json", "jsonl", "csv", "tsv", "sql", "xml", "yaml", "toml", "markdown", "html", "xlsx"], "json"),
    ],
    samples: [
      { count: 2, seed: "demo", children: 2 },
      { count: 3, seed: "khmer", locale: "kh", children: 3, format: "csv" },
    ],
    related: ["fake-person-generator", "emergency-contact-generator", "fake-customer-generator"],
    refs: ["faker"],
    synthetic: true,
    what: ["family households", "គ្រួសារ"],
    run: async (o) => {
      const run = startRun(o, { count: 3 });
      const kids = o.int("children", 2, 0, 8);
      const rows = [];
      for (let f = 0; f < run.count; f++) {
        const r = run.rng.fork(`family${f}`);
        const surname = rowGenerator(parseFields("lastName"), r, run.loc, run.anchor)(0);
        const person = (id: string, role: string, gender: string, minAge: number, maxAge: number, i: number) => {
          const row = rowGenerator(parseFields("firstName,firstNameLatin"), r.fork(id), run.loc, run.anchor, { gender })(i);
          const age = r.int(minAge, maxAge);
          return {
            familyId: `FAM-${String(f + 1).padStart(4, "0")}`,
            role,
            firstName: row.firstName,
            lastName: surname.lastName,
            gender,
            age,
            dob: isoDate(birthDate(run.anchor, age, r.int(0, 364))),
          };
        };
        rows.push(person("dad", "father", "male", 30, 60, 0), person("mom", "mother", "female", 28, 58, 1));
        // No child may be born before the younger parent turned 18.
        const oldest = Math.min(25, Math.min(...rows.slice(-2).map((p) => p.age)) - 18);
        for (let k = 0; k < kids; k++)
          rows.push(person(`kid${k}`, k % 2 ? "daughter" : "son", k % 2 ? "female" : "male", 1, oldest, 2 + k));
      }
      return emit(rows, run, "families");
    },
  },
  "emergency-contact-generator": records({
    fields: "personId:seq(1),person:fullName,contact:otherName,relation,phone,email,address",
    what: ["emergency contacts", "ទំនាក់ទំនងពេលអាសន្ន"],
    related: ["family-profile-generator", "contact-list-generator", "patient-registration-generator"],
    name: "emergency-contacts",
    synthetic: true,
  }),
};
