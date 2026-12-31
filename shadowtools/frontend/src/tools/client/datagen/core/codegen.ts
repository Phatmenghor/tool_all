/* Code-generation helpers: map field types to the call that makes the same kind of value in each faker library, and format literals per language. */
import type { FieldSpec } from "./fields";

export type Lib = "java" | "datafaker" | "js" | "ts" | "python" | "csharp" | "php" | "ruby" | "go" | "kotlin" | "rust";
type Expr = (a: string[]) => string;
const num = (v: string | undefined, d: number) => (v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Number(v) : d);

/** Calls per library; a missing entry means "embed the generated sample as a literal". */
const MAP: Record<string, Partial<Record<Lib, Expr>>> = {
  firstName: {
    java: () => "faker.name().firstName()",
    datafaker: () => "faker.name().firstName()",
    kotlin: () => "faker.name().firstName()",
    js: () => "faker.person.firstName()",
    ts: () => "faker.person.firstName()",
    python: () => "fake.first_name()",
    csharp: () => "f.Name.FirstName()",
    php: () => "$faker->firstName",
    ruby: () => "Faker::Name.first_name",
    go: () => "gofakeit.FirstName()",
    rust: () => "FirstName().fake_with_rng::<String, _>(&mut rng)",
  },
  firstNameLatin: {
    java: () => "faker.name().firstName()",
    datafaker: () => "faker.name().firstName()",
    kotlin: () => "faker.name().firstName()",
    js: () => "faker.person.firstName()",
    ts: () => "faker.person.firstName()",
    python: () => "fake.first_name()",
    csharp: () => "f.Name.FirstName()",
    php: () => "$faker->firstName",
    ruby: () => "Faker::Name.first_name",
    go: () => "gofakeit.FirstName()",
    rust: () => "FirstName().fake_with_rng::<String, _>(&mut rng)",
  },
  lastName: {
    java: () => "faker.name().lastName()",
    datafaker: () => "faker.name().lastName()",
    kotlin: () => "faker.name().lastName()",
    js: () => "faker.person.lastName()",
    ts: () => "faker.person.lastName()",
    python: () => "fake.last_name()",
    csharp: () => "f.Name.LastName()",
    php: () => "$faker->lastName",
    ruby: () => "Faker::Name.last_name",
    go: () => "gofakeit.LastName()",
    rust: () => "LastName().fake_with_rng::<String, _>(&mut rng)",
  },
  lastNameLatin: {
    java: () => "faker.name().lastName()",
    datafaker: () => "faker.name().lastName()",
    kotlin: () => "faker.name().lastName()",
    js: () => "faker.person.lastName()",
    ts: () => "faker.person.lastName()",
    python: () => "fake.last_name()",
    csharp: () => "f.Name.LastName()",
    php: () => "$faker->lastName",
    ruby: () => "Faker::Name.last_name",
    go: () => "gofakeit.LastName()",
    rust: () => "LastName().fake_with_rng::<String, _>(&mut rng)",
  },
  fullName: {
    java: () => "faker.name().fullName()",
    datafaker: () => "faker.name().fullName()",
    kotlin: () => "faker.name().fullName()",
    js: () => "faker.person.fullName()",
    ts: () => "faker.person.fullName()",
    python: () => "fake.name()",
    csharp: () => "f.Name.FullName()",
    php: () => "$faker->name",
    ruby: () => "Faker::Name.name",
    go: () => "gofakeit.Name()",
    rust: () => "Name().fake_with_rng::<String, _>(&mut rng)",
  },
  fullNameLatin: {
    java: () => "faker.name().fullName()",
    datafaker: () => "faker.name().fullName()",
    kotlin: () => "faker.name().fullName()",
    js: () => "faker.person.fullName()",
    ts: () => "faker.person.fullName()",
    python: () => "fake.name()",
    csharp: () => "f.Name.FullName()",
    php: () => "$faker->name",
    ruby: () => "Faker::Name.name",
    go: () => "gofakeit.Name()",
    rust: () => "Name().fake_with_rng::<String, _>(&mut rng)",
  },
  email: {
    java: () => "faker.internet().emailAddress()",
    datafaker: () => "faker.internet().emailAddress()",
    kotlin: () => "faker.internet().emailAddress()",
    js: () => "faker.internet.email()",
    ts: () => "faker.internet.email()",
    python: () => "fake.email()",
    csharp: () => "f.Internet.Email()",
    php: () => "$faker->email",
    ruby: () => "Faker::Internet.email",
    go: () => "gofakeit.Email()",
    rust: () => "SafeEmail().fake_with_rng::<String, _>(&mut rng)",
  },
  phone: {
    java: () => "faker.phoneNumber().cellPhone()",
    datafaker: () => "faker.phoneNumber().cellPhone()",
    kotlin: () => "faker.phoneNumber().cellPhone()",
    js: () => "faker.phone.number()",
    ts: () => "faker.phone.number()",
    python: () => "fake.phone_number()",
    csharp: () => "f.Phone.PhoneNumber()",
    php: () => "$faker->phoneNumber",
    ruby: () => "Faker::PhoneNumber.cell_phone",
    go: () => "gofakeit.Phone()",
    rust: () => "PhoneNumber().fake_with_rng::<String, _>(&mut rng)",
  },
  city: {
    java: () => "faker.address().city()",
    datafaker: () => "faker.address().city()",
    kotlin: () => "faker.address().city()",
    js: () => "faker.location.city()",
    ts: () => "faker.location.city()",
    python: () => "fake.city()",
    csharp: () => "f.Address.City()",
    php: () => "$faker->city",
    ruby: () => "Faker::Address.city",
    go: () => "gofakeit.City()",
    rust: () => "CityName().fake_with_rng::<String, _>(&mut rng)",
  },
  country: {
    java: () => "faker.address().country()",
    datafaker: () => "faker.address().country()",
    kotlin: () => "faker.address().country()",
    js: () => "faker.location.country()",
    ts: () => "faker.location.country()",
    python: () => "fake.country()",
    csharp: () => "f.Address.Country()",
    php: () => "$faker->country",
    ruby: () => "Faker::Address.country",
    go: () => "gofakeit.Country()",
    rust: () => "CountryName().fake_with_rng::<String, _>(&mut rng)",
  },
  streetAddress: {
    java: () => "faker.address().streetAddress()",
    datafaker: () => "faker.address().streetAddress()",
    kotlin: () => "faker.address().streetAddress()",
    js: () => "faker.location.streetAddress()",
    ts: () => "faker.location.streetAddress()",
    python: () => "fake.street_address()",
    csharp: () => "f.Address.StreetAddress()",
    php: () => "$faker->streetAddress",
    ruby: () => "Faker::Address.street_address",
    go: () => "gofakeit.Street()",
  },
  companyName: {
    java: () => "faker.company().name()",
    datafaker: () => "faker.company().name()",
    kotlin: () => "faker.company().name()",
    js: () => "faker.company.name()",
    ts: () => "faker.company.name()",
    python: () => "fake.company()",
    csharp: () => "f.Company.CompanyName()",
    php: () => "$faker->company",
    ruby: () => "Faker::Company.name",
    go: () => "gofakeit.Company()",
    rust: () => "CompanyName().fake_with_rng::<String, _>(&mut rng)",
  },
  jobTitle: {
    java: () => "faker.job().title()",
    datafaker: () => "faker.job().title()",
    kotlin: () => "faker.job().title()",
    js: () => "faker.person.jobTitle()",
    ts: () => "faker.person.jobTitle()",
    python: () => "fake.job()",
    csharp: () => "f.Name.JobTitle()",
    php: () => "$faker->jobTitle",
    ruby: () => "Faker::Job.title",
    go: () => "gofakeit.JobTitle()",
  },
  uuid: {
    java: () => "UUID.randomUUID().toString()",
    datafaker: () => "faker.internet().uuid()",
    kotlin: () => "faker.internet().uuid()",
    js: () => "faker.string.uuid()",
    ts: () => "faker.string.uuid()",
    python: () => "fake.uuid4()",
    csharp: () => "Guid.NewGuid()",
    php: () => "$faker->uuid",
    ruby: () => "SecureRandom.uuid",
    go: () => "gofakeit.UUID()",
  },
  int: {
    java: (a) => `faker.number().numberBetween(${num(a[0], 1)}, ${num(a[1], 100)})`,
    datafaker: (a) => `faker.number().numberBetween(${num(a[0], 1)}, ${num(a[1], 100)})`,
    kotlin: (a) => `faker.number().numberBetween(${num(a[0], 1)}, ${num(a[1], 100)})`,
    js: (a) => `faker.number.int({ min: ${num(a[0], 1)}, max: ${num(a[1], 100)} })`,
    ts: (a) => `faker.number.int({ min: ${num(a[0], 1)}, max: ${num(a[1], 100)} })`,
    python: (a) => `fake.random_int(min=${num(a[0], 1)}, max=${num(a[1], 100)})`,
    csharp: (a) => `f.Random.Int(${num(a[0], 1)}, ${num(a[1], 100)})`,
    php: (a) => `$faker->numberBetween(${num(a[0], 1)}, ${num(a[1], 100)})`,
    ruby: (a) => `rand(${num(a[0], 1)}..${num(a[1], 100)})`,
    go: (a) => `gofakeit.Number(${num(a[0], 1)}, ${num(a[1], 100)})`,
  },
  decimal: {
    java: (a) => `faker.number().randomDouble(2, ${num(a[0], 1)}, ${num(a[1], 500)})`,
    datafaker: (a) => `faker.number().randomDouble(2, ${num(a[0], 1)}, ${num(a[1], 500)})`,
    kotlin: (a) => `faker.number().randomDouble(2, ${num(a[0], 1)}, ${num(a[1], 500)})`,
    js: (a) => `faker.number.float({ min: ${num(a[0], 1)}, max: ${num(a[1], 500)}, fractionDigits: 2 })`,
    ts: (a) => `faker.number.float({ min: ${num(a[0], 1)}, max: ${num(a[1], 500)}, fractionDigits: 2 })`,
    python: (a) => `round(fake.pyfloat(min_value=${num(a[0], 1)}, max_value=${num(a[1], 500)}), 2)`,
    csharp: (a) => `f.Random.Decimal(${num(a[0], 1)}m, ${num(a[1], 500)}m)`,
    php: (a) => `$faker->randomFloat(2, ${num(a[0], 1)}, ${num(a[1], 500)})`,
    ruby: (a) => `rand(${num(a[0], 1)}.0..${num(a[1], 500)}.0).round(2)`,
    go: (a) => `gofakeit.Float64Range(${num(a[0], 1)}, ${num(a[1], 500)})`,
  },
  boolean: {
    java: () => "faker.bool().bool()",
    datafaker: () => "faker.bool().bool()",
    kotlin: () => "faker.bool().bool()",
    js: () => "faker.datatype.boolean()",
    ts: () => "faker.datatype.boolean()",
    python: () => "fake.pybool()",
    csharp: () => "f.Random.Bool()",
    php: () => "$faker->boolean",
    ruby: () => "[true, false].sample",
    go: () => "gofakeit.Bool()",
  },
  sentence: {
    java: () => "faker.lorem().sentence()",
    datafaker: () => "faker.lorem().sentence()",
    kotlin: () => "faker.lorem().sentence()",
    js: () => "faker.lorem.sentence()",
    ts: () => "faker.lorem.sentence()",
    python: () => "fake.sentence()",
    csharp: () => "f.Lorem.Sentence()",
    php: () => "$faker->sentence",
    ruby: () => "Faker::Lorem.sentence",
    go: () => "gofakeit.Sentence(8)",
  },
  paragraph: {
    java: () => "faker.lorem().paragraph()",
    datafaker: () => "faker.lorem().paragraph()",
    kotlin: () => "faker.lorem().paragraph()",
    js: () => "faker.lorem.paragraph()",
    ts: () => "faker.lorem.paragraph()",
    python: () => "fake.paragraph()",
    csharp: () => "f.Lorem.Paragraph()",
    php: () => "$faker->paragraph",
    ruby: () => "Faker::Lorem.paragraph",
    go: () => 'gofakeit.Paragraph(1, 3, 8, " ")',
  },
  word: {
    java: () => "faker.lorem().word()",
    datafaker: () => "faker.lorem().word()",
    kotlin: () => "faker.lorem().word()",
    js: () => "faker.lorem.word()",
    ts: () => "faker.lorem.word()",
    python: () => "fake.word()",
    csharp: () => "f.Lorem.Word()",
    php: () => "$faker->word",
    ruby: () => "Faker::Lorem.word",
    go: () => "gofakeit.Word()",
  },
  username: {
    java: () => "faker.name().username()",
    datafaker: () => "faker.internet().username()",
    kotlin: () => "faker.internet().username()",
    js: () => "faker.internet.username()",
    ts: () => "faker.internet.username()",
    python: () => "fake.user_name()",
    csharp: () => "f.Internet.UserName()",
    php: () => "$faker->userName",
    ruby: () => "Faker::Internet.username",
    go: () => "gofakeit.Username()",
  },
  url: {
    java: () => "faker.internet().url()",
    datafaker: () => "faker.internet().url()",
    kotlin: () => "faker.internet().url()",
    js: () => "faker.internet.url()",
    ts: () => "faker.internet.url()",
    python: () => "fake.url()",
    csharp: () => "f.Internet.Url()",
    php: () => "$faker->url",
    ruby: () => "Faker::Internet.url",
    go: () => "gofakeit.URL()",
  },
  ipv4: {
    java: () => "faker.internet().ipV4Address()",
    datafaker: () => "faker.internet().ipV4Address()",
    kotlin: () => "faker.internet().ipV4Address()",
    js: () => "faker.internet.ipv4()",
    ts: () => "faker.internet.ipv4()",
    python: () => "fake.ipv4()",
    csharp: () => "f.Internet.Ip()",
    php: () => "$faker->ipv4",
    ruby: () => "Faker::Internet.ip_v4_address",
    go: () => "gofakeit.IPv4Address()",
  },
  product: {
    java: () => "faker.commerce().productName()",
    datafaker: () => "faker.commerce().productName()",
    kotlin: () => "faker.commerce().productName()",
    js: () => "faker.commerce.productName()",
    ts: () => "faker.commerce.productName()",
    python: () => "fake.catch_phrase()",
    csharp: () => "f.Commerce.ProductName()",
    php: () => "$faker->words(2, true)",
    ruby: () => "Faker::Commerce.product_name",
    go: () => "gofakeit.ProductName()",
  },
  price: {
    java: () => "faker.commerce().price()",
    datafaker: () => "faker.commerce().price()",
    kotlin: () => "faker.commerce().price()",
    js: () => "faker.commerce.price()",
    ts: () => "faker.commerce.price()",
    python: () => "fake.pydecimal(left_digits=3, right_digits=2, positive=True)",
    csharp: () => "f.Commerce.Price()",
    php: () => "$faker->randomFloat(2, 1, 500)",
    ruby: () => "Faker::Commerce.price",
    go: () => "gofakeit.Price(1, 500)",
  },
  color: {
    java: () => "faker.color().name()",
    datafaker: () => "faker.color().name()",
    kotlin: () => "faker.color().name()",
    js: () => "faker.color.human()",
    ts: () => "faker.color.human()",
    python: () => "fake.color_name()",
    csharp: () => "f.Commerce.Color()",
    php: () => "$faker->colorName",
    ruby: () => "Faker::Color.color_name",
    go: () => "gofakeit.Color()",
  },
  pastDate: {
    java: () => "faker.date().past(365, TimeUnit.DAYS)",
    datafaker: () => "faker.timeAndDate().past(365, TimeUnit.DAYS)",
    kotlin: () => "faker.timeAndDate().past(365, TimeUnit.DAYS)",
    js: () => "faker.date.past()",
    ts: () => "faker.date.past()",
    python: () => "fake.past_date()",
    csharp: () => "f.Date.Past()",
    php: () => "$faker->dateTimeThisYear",
    ruby: () => "Faker::Date.backward(days: 365)",
    go: () => "gofakeit.PastDate()",
  },
};
MAP.date = MAP.pastDate;
MAP.datetime = MAP.pastDate;
MAP.company = MAP.companyName;
MAP.address = MAP.streetAddress;
MAP.id = MAP.int;
MAP.float = MAP.decimal;
MAP.rating = MAP.decimal;

export const callFor = (lib: Lib, s: FieldSpec): string | null => MAP[s.type]?.[lib]?.(s.args) ?? null;

export const LIB_NAME: Record<Lib, string> = {
  java: "JavaFaker",
  datafaker: "Datafaker",
  js: "@faker-js/faker",
  ts: "@faker-js/faker",
  python: "Faker",
  csharp: "Bogus",
  php: "FakerPHP",
  ruby: "Faker (Ruby)",
  go: "gofakeit",
  kotlin: "Datafaker (Kotlin)",
  rust: "fake-rs",
};

export const camel = (s: string): string =>
  s.replace(/[^A-Za-z0-9]+(.)?/g, (_m, c: string | undefined) => (c ? c.toUpperCase() : "")).replace(/^[A-Z]/, (c) => c.toLowerCase()) ||
  "value";
export const pascal = (s: string): string => {
  const c = camel(s);
  return c[0].toUpperCase() + c.slice(1);
};
export const snake = (s: string): string =>
  s
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .toLowerCase();

/** A value as a literal in a language family. */
export function lit(v: unknown, lang: "c" | "py" | "ruby" | "php" | "go" | "rust" | "sql" = "c"): string {
  if (v === null || v === undefined)
    return lang === "py"
      ? "None"
      : lang === "ruby"
        ? "nil"
        : lang === "php"
          ? "null"
          : lang === "go"
            ? "nil"
            : lang === "rust"
              ? "None"
              : "null";
  if (typeof v === "boolean") return lang === "py" ? (v ? "True" : "False") : String(v);
  if (typeof v === "number") return String(v);
  const s = typeof v === "object" ? JSON.stringify(v) : String(v);
  if (lang === "ruby" || lang === "php") return `'${s.replaceAll("\\", "\\\\").replaceAll("'", "\\'")}'`;
  if (lang === "py") return JSON.stringify(s);
  return JSON.stringify(s);
}
export const javaType = (v: unknown): string =>
  typeof v === "boolean" ? "boolean" : typeof v === "number" ? (Number.isInteger(v) ? "long" : "double") : "String";
export const csType = (v: unknown): string =>
  typeof v === "boolean" ? "bool" : typeof v === "number" ? (Number.isInteger(v) ? "long" : "decimal") : "string";
export const tsType = (v: unknown): string => (typeof v === "boolean" ? "boolean" : typeof v === "number" ? "number" : "string");
export const pyType = (v: unknown): string =>
  typeof v === "boolean" ? "BooleanField" : typeof v === "number" ? (Number.isInteger(v) ? "IntegerField" : "FloatField") : "CharField";
