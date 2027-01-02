/* JSON Tools: the "JSON to <language>" engines. Each reads the sample, infers types once (infer.ts) and calls one renderer (langs.ts). */
import { Opts } from "../shared/opts";
import { TextOut } from "../shared/report";
import { J, dump, indentOf, out, readJson } from "./core";
import { RENDERERS, java, luaLit, makeCtx, perlLit, pyLiteral, pythonModels, rLit, indentOpt } from "./langs";
import { ident } from "./infer";

type Fn = (o: Opts) => TextOut;
const WARN = "The code is only text. It is never run, so check it with your own compiler before you use it.";

const make =
  (file: string, render: (value: J, o: Opts, root: string) => string, defRoot = "Root"): Fn =>
  (o) => {
    const { value, warnings } = readJson(o);
    const root = (o.str("rootName", defRoot) ?? defRoot).replace(/[^\p{L}\p{N}_]/gu, "") || defRoot;
    return out(render(value, o, root) + "\n", file, { size: "" }, undefined, [WARN, ...warnings]);
  };
const viaRenderer = (name: string, file: string, defRoot = "Root", override: Record<string, unknown> = {}): Fn =>
  make(file, (value, o) => RENDERERS[name](makeCtx(value, new Opts({ ...o.raw, ...override }), defRoot)), defRoot);

const objectLiteral = (v: J, ind: string, quoteKeys: boolean): string => {
  const go = (x: J, d: number): string => {
    const pad = ind.repeat(d + 1),
      end = ind.repeat(d);
    if (Array.isArray(x)) return x.length ? `[\n${x.map((y) => pad + go(y, d + 1)).join(",\n")}\n${end}]` : "[]";
    if (x !== null && typeof x === "object") {
      const ks = Object.keys(x);
      return ks.length
        ? `{\n${ks.map((k) => `${pad}${!quoteKeys && /^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}: ${go((x as { [k: string]: J })[k], d + 1)}`).join(",\n")}\n${end}}`
        : "{}";
    }
    return JSON.stringify(x);
  };
  return go(v, 0);
};

const javascript: Fn = (o) => {
  if ((o.str("kind", "object") ?? "object") === "object") {
    const { value } = readJson(o);
    const name = ident((o.str("rootName", "data") ?? "data") || "data", "camel", "ts", true);
    return out(`${o.str("declaration", "const") ?? "const"} ${name} = ${objectLiteral(value, indentOpt(o), o.bool("quoteKeys", false))};\n`, "data.js", {}, undefined, [
      WARN,
    ]);
  }
  return viaRenderer("jsdoc", "types.js")(o);
};
const python: Fn = (o) => {
  const kind = o.str("kind", "dataclass") ?? "dataclass";
  const { value } = readJson(o);
  if (kind === "dict")
    return out(
      `${ident((o.str("rootName", "data") ?? "data") || "data", "snake", "python", true)} = ${pyLiteral(value, 0, indentOpt(o))}\n`,
      "data.py",
      {},
      undefined,
      [WARN],
    );
  return out(pythonModels(makeCtx(value, o, "Root"), kind as "dataclass") + "\n", "models.py", {}, undefined, [WARN]);
};
const javaFlavor = (mode: "class" | "record" | "lombok" | "dto" | "entity", file: string): Fn =>
  make(file, (value, o) => java(makeCtx(value, o, mode === "dto" ? "Root" : "Root"), mode));
const javaMain: Fn = (o) => {
  const kind = (o.str("kind", "class") ?? "class") as "class" | "record" | "lombok";
  return javaFlavor(kind, "Root.java")(o);
};
const lua: Fn = (o) => {
  const { value } = readJson(o);
  return out(
    `${o.bool("local", true) ? "local " : ""}${ident((o.str("rootName", "data") ?? "data") || "data", "snake", "lua", true)} = ${luaLit(value, indentOpt(o))}\n`,
    "data.lua",
    {},
    undefined,
    [WARN],
  );
};
const perl: Fn = (o) => {
  const { value } = readJson(o);
  return out(
    `use strict;\nuse warnings;\nuse utf8; # the string literals below are UTF-8\n\n${o.bool("packageVariable", false) ? "our" : "my"} $${ident((o.str("rootName", "data") ?? "data") || "data", "snake", "perl", true)} = ${perlLit(value, indentOpt(o))};\n`,
    "data.pl",
    {},
    undefined,
    [WARN, "Perl has no true/false/null: true becomes 1, false becomes 0 and null becomes undef."],
  );
};
const rlang: Fn = (o) => {
  const { value } = readJson(o);
  return out(
    `${ident((o.str("rootName", "data") ?? "data") || "data", "snake", "r", true)} ${o.bool("useEquals", false) ? "=" : "<-"} ${rLit(value, indentOpt(o))}\n`,
    "data.R",
    {},
    undefined,
    [WARN],
  );
};

const reactProps: Fn = (o) =>
  make(
    "props.ts",
    (value, opts) =>
      RENDERERS.typescript(
        makeCtx(
          value,
          new Opts({
            ...opts.raw,
            kind: "interface",
            export: true,
            semicolons: true,
            rootName: `${opts.str("rootName", "Item") ?? "Item"}Props`,
          }),
          "ItemProps",
        ),
      ) +
      `\n\nexport function ${opts.str("rootName", "Item") ?? "Item"}Card(props: ${opts.str("rootName", "Item") ?? "Item"}Props) {\n${indentOpt(opts)}return <pre>{JSON.stringify(props, null, 2)}</pre>;\n}`,
    "ItemProps",
  )(o);

export const CODE_TOOLS: Record<string, Fn> = {
  "json-to-typescript": viaRenderer("typescript", "types.ts"),
  "json-to-javascript": javascript,
  "json-to-java": javaMain,
  "json-to-python": python,
  "json-to-go": viaRenderer("go", "model.go"),
  "json-to-kotlin": viaRenderer("kotlin", "Model.kt"),
  "json-to-dart": viaRenderer("dart", "model.dart"),
  "json-to-csharp": viaRenderer("csharp", "Model.cs"),
  "json-to-cpp": viaRenderer("cpp", "model.hpp"),
  "json-to-php": viaRenderer("php", "Model.php"),
  "json-to-swift": viaRenderer("swift", "Model.swift"),
  "json-to-rust": viaRenderer("rust", "model.rs"),
  "json-to-ruby": viaRenderer("ruby", "model.rb"),
  "json-to-scala": viaRenderer("scala", "Model.scala"),
  "json-to-objective-c": viaRenderer("objc", "Model.h"),
  "json-to-groovy": viaRenderer("groovy", "Model.groovy"),
  "json-to-lua": lua,
  "json-to-perl": perl,
  "json-to-r": rlang,
  "json-to-elixir": viaRenderer("elixir", "model.ex"),
  "json-to-haskell": viaRenderer("haskell", "Model.hs"),
  "json-to-visual-basic": viaRenderer("vb", "Model.vb"),
  "json-to-spring-boot-dto": javaFlavor("dto", "RootDto.java"),
  "json-to-jpa-entity": javaFlavor("entity", "Entity.java"),
  "json-to-java-lombok": javaFlavor("lombok", "Root.java"),
  "json-to-java-record": javaFlavor("record", "Root.java"),
  "json-to-react-props": reactProps,
  "json-to-angular-interface": viaRenderer("typescript", "model.ts", "Root", { kind: "interface", export: true }),
  "json-to-python-pydantic": make("models.py", (value, o) => pythonModels(makeCtx(value, o, "Root"), "pydantic")),
  "json-to-python-dataclass": make("models.py", (value, o) => pythonModels(makeCtx(value, o, "Root"), "dataclass")),
};
export { dump, indentOf };
