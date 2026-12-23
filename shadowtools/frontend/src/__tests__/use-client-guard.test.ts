import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const SRC = path.resolve(__dirname, "..");
const CLIENT_API =
  /\b(useOptionalI18n|useI18n|useState|useEffect|useLayoutEffect|useReducer|useRef|useContext|useCallback|useMemo|useTransition|useDispatch|useSelector|useRouter|usePathname|useSearchParams)\s*\(/;

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === "__tests__" || e.name === "node_modules") continue;
      walk(full, out);
    } else if (e.name.endsWith(".tsx") && !/\.(test|spec)\.tsx$/.test(e.name)) out.push(full);
  }
  return out;
}

/* Strip comments so a hook name in a comment is not counted. */
function code(src: string) {
  return src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

describe("use client guard", () => {
  it("every .tsx file that calls a client hook starts with the use client directive", () => {
    const offenders = walk(SRC)
      .filter((f) => {
        const text = fs.readFileSync(f, "utf8");
        if (!CLIENT_API.test(code(text))) return false;
        const head = text.split("\n").slice(0, 5).join("\n");
        return !/^\s*["']use client["'];?\s*$/m.test(head);
      })
      .map((f) => path.relative(SRC, f));
    expect(offenders, `Add "use client" at the top of:\n${offenders.join("\n")}`).toEqual([]);
  });
});
