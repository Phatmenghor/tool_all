/* Turns a parsed field spec into a deterministic row generator (one independent random stream per row). */
import { COUNTRIES, type Loc } from "./banks";
import { fieldFn, type Ctx, type FieldSpec } from "./fields";
import type { Row } from "./format";
import type { Rng } from "./rng";

export function rowGenerator(
  specs: readonly FieldSpec[],
  rng: Rng,
  loc: Loc,
  anchor: number,
  init: Record<string, unknown> = {},
): (i: number) => Row {
  const countryPerm = rng.fork("country-order").shuffle(COUNTRIES.map((_, k) => k));
  return (i) => {
    const r = rng.fork(`row${i}`);
    const row: Row = {};
    const c: Ctx = { r, loc, i, row, memo: { countryPerm, ...init }, anchor, args: [] };
    for (const s of specs) {
      c.args = s.args;
      // defineProperty so a column named "__proto__" stays an ordinary column.
      Object.defineProperty(row, s.name, { value: fieldFn(s.type)(c), enumerable: true, writable: true, configurable: true });
    }
    return row;
  };
}
