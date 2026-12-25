/* Template engine: replaces {type}, {type(arg;arg)}, {i} (zero-based) and {n} (one-based) with seeded values for each output line. */
import { fieldFn, hasField, type Ctx } from "./fields";
import { fail, type Run } from "./spec";

export function renderTemplate(template: string, run: Run, count = run.count): string[] {
  const tokens = [...template.matchAll(/\{([A-Za-z0-9_]+)(?:\(([^)]*)\))?\}/g)];
  for (const t of tokens) if (!["i", "n"].includes(t[1]) && !hasField(t[1])) fail("unknownField", { field: t[1] });
  return Array.from({ length: count }, (_, i) => {
    const r = run.rng.fork(`tpl${i}`);
    const c: Ctx = { r, loc: run.loc, i, row: {}, memo: {}, anchor: run.anchor, args: [] };
    return template.replace(/\{([A-Za-z0-9_]+)(?:\(([^)]*)\))?\}/g, (_m, name: string, args?: string) => {
      if (name === "i") return String(i);
      if (name === "n") return String(i + 1);
      c.args = args === undefined ? [] : args.split(";").map((x) => x.trim());
      return String(fieldFn(name)(c));
    });
  });
}
