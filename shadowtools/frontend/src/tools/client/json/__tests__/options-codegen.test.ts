import { expect, it } from "vitest";
import { Opts } from "../../shared/opts";
import { JSON_ENGINES } from "..";
import { CODE_TOOLS } from "../codegen";

const render = (lang: string, options: Record<string, string | boolean> = {}) =>
  CODE_TOOLS["json-to-" + lang](new Opts({ input: '{"zzz":1,"aaa":2,"user_ID":"2024-01-02T03:04:05Z"}', ...options })).text;

for (const slug of Object.keys(CODE_TOOLS)) {
  const lang = slug.slice(8);
  if (["javascript", "lua", "perl", "r"].includes(lang)) continue;
  it(`sorts ${lang} fields only on request`, () => {
    expect(render(lang)).toEqual(render(lang, { sortFields: false }));
    expect(render(lang)).toMatch(/zzz[\s\S]*aaa/i);
    expect(render(lang, { sortFields: true })).toMatch(/aaa[\s\S]*zzz/i);
  });
}

function check(languages: string, name: string, expected: string, value: boolean | string = true) {
  for (const lang of languages.split(" ")) {
    it(`${lang} ${name} = ${value}`, () => {
      expect(render(lang)).not.toContain(expected);
      expect(render(lang, { [name]: value })).toContain(expected);
    });
  }
}

check("javascript", "quoteKeys", '"zzz": 1');
it("supports global Lua assignments", () => expect(render("lua", { local: false })).toMatch(/^data =/));
check("perl", "packageVariable", "our $data");
check("r", "useEquals", "data = list(");
check("typescript react-props angular-interface", "allOptional", "zzz?: number");
check("react-props angular-interface", "readonly", "readonly zzz:");
check("java java-lombok java-record spring-boot-dto jpa-entity", "dates", "java.time.OffsetDateTime");
check("python python-pydantic python-dataclass", "dates", ": datetime");
check("python python-dataclass", "frozen", "@dataclass(frozen=True)");
check("go", "dates", "time.Time");
check("go", "omitEmpty", 'json:"zzz,omitempty"');
check("kotlin swift", "mutable", "var zzz:");
check("groovy", "canonical", "@groovy.transform.Canonical");
check("php", "finalClass", "final class Root");
check("rust", "clone", "Debug, Clone, Serialize");
check("haskell", "deriveEq", "Show, Eq, Generic");
check("cpp", "useDefaults", "NLOHMANN_DEFINE_TYPE_NON_INTRUSIVE(", false);
check("dart", "fieldMode", "final int? zzz;", "nullable");
check("dart", "copyWith", "zzz: zzz ?? this.zzz");
check("dart", "fieldStyle", '"user_ID": user_id', "snake");
check("dart", "fieldStyle", '"user_ID": user_ID', "keep");

it("removes const for mutable fields and requires missing values on request", () => {
  const code = render("dart", { input: '[{"a":1}, {"b":2}]', finalFields: false, fieldMode: "required" });
  expect(code).toContain("int a;");
  expect(code).toContain("required this.a");
  expect(code).not.toMatch(/const |final /);
});

it("puts the main class first", async () => {
  for (const lang of ["python", "python-dataclass", "python-pydantic", "php", "typescript", "java", "go"]) {
    const run = await JSON_ENGINES["json-to-" + lang]({ text: "", options: { input: '{"id":1,"address":{"city":"x"}}' }, files: [] });
    const code = (run as { text: string }).text;
    expect(code.search(/(class|interface|struct|type) Root\b/)).toBeLessThan(code.search(/(class|interface|struct|type) Address\b/));
  }
});

check("typescript", "fieldMode", "zzz: number | null", "nullable");
check("python python-dataclass python-pydantic", "fieldMode", "Optional[int]", "nullable");
check("java java-lombok java-record spring-boot-dto jpa-entity", "fieldMode", "@NotNull", "required");
check("go", "fieldMode", "*int64", "nullable");
check("kotlin", "fieldMode", "Long?", "nullable");
check("visual-basic", "fieldMode", "As Long?", "nullable");
