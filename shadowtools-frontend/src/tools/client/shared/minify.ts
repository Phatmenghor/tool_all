/* JavaScript and CSS minifiers for the browser (rjsmin follows jsmin.c; this is a jsmin.c port. The CSS minifier follows rcssmin's rules:
 * comments and whitespace removed, `!` comments optionally kept, strings and url() untouched). */

class Unterminated extends Error {}

/** Port of Douglas Crockford's jsmin.c (with rjsmin's optional keeping of /*! comments). */
export function jsmin(src: string, keepBang = false): string {
  const bang: string[] = [];
  if (keepBang) src = src.replace(/\/\*![\s\S]*?\*\//g, (m) => `/*@@BANG${bang.push(m) - 1}@@*/`);
  const EOF = "";
  let pos = 0;
  let lookahead: string | null = null;
  let out = "";
  let a = "\n";
  let b = "";
  let x = EOF;
  let y = EOF;
  const isAlnum = (c: string) => c !== EOF && (/[a-zA-Z0-9_$\\]/.test(c) || c.charCodeAt(0) > 126);
  const get = (): string => {
    let c: string;
    if (lookahead !== null) {
      c = lookahead;
      lookahead = null;
    } else c = pos < src.length ? src[pos++] : EOF;
    if (c === EOF || c >= " " || c === "\n") return c;
    if (c === "\r") return "\n";
    return " ";
  };
  const peek = () => (lookahead = get());
  const next = (): string => {
    let c = get();
    if (c === "/") {
      const p = peek();
      if (p === "/") {
        for (;;) {
          c = get();
          if (c <= "\n") break;
        }
      } else if (p === "*") {
        get();
        let keep = "/*";
        while (c !== " ") {
          const d = get();
          keep += d;
          if (d === "*") {
            if (peek() === "/") {
              get();
              c = " ";
            }
          } else if (d === EOF) throw new Unterminated("Unterminated comment.");
        }
        if (keepBang && keep.startsWith("/*@@BANG")) {
          out += keep.replace(/^\/\*@@BANG(\d+)@@\*?$/, (_m, i) => bang[Number(i)]);
        }
      }
    }
    y = x;
    x = c;
    return c;
  };
  const action = (d: number) => {
    if (d === 1) {
      out += a;
      if ((y === "\n" || y === " ") && "+-*/".includes(a) && a && b && "+-*/".includes(b)) out += y;
    }
    if (d <= 2) {
      a = b;
      if (a === "'" || a === '"' || a === "`") {
        for (;;) {
          out += a;
          a = get();
          if (a === b) break;
          if (a === "\\") {
            out += a;
            a = get();
          }
          if (a === EOF) throw new Unterminated("Unterminated string literal.");
        }
      }
    }
    b = next();
    if (b === "/" && "(,=:[!&|?+-~*/{};".includes(a) && a !== EOF) {
      out += a;
      if (a === "/" || a === "*") out += " ";
      out += b;
      for (;;) {
        a = get();
        if (a === "[") {
          for (;;) {
            out += a;
            a = get();
            if (a === "]") break;
            if (a === "\\") {
              out += a;
              a = get();
            }
            if (a === EOF) throw new Unterminated("Unterminated set in Regular Expression literal.");
          }
        } else if (a === "/") {
          const p = peek();
          if (p === "/" || p === "*") throw new Unterminated("Unterminated set in Regular Expression literal.");
          break;
        } else if (a === "\\") {
          out += a;
          a = get();
        }
        if (a === EOF) throw new Unterminated("Unterminated Regular Expression literal.");
        out += a;
      }
      b = next();
    }
  };
  if (src.charCodeAt(0) === 0xfeff) pos = 1;
  action(3);
  while (a !== EOF) {
    if (a === " ") action(isAlnum(b) ? 1 : 2);
    else if (a === "\n") {
      if ("{[(+-!~".includes(b) && b !== EOF) action(1);
      else if (b === " ") action(3);
      else action(isAlnum(b) ? 1 : 2);
    } else if (b === " ") action(isAlnum(a) ? 1 : 3);
    else if (b === "\n") {
      if ("}])+-\"'`".includes(a)) action(1);
      else action(isAlnum(a) ? 1 : 3);
    } else action(1);
  }
  return out.replace(/^\s+|\s+$/g, "");
}

/** CSS minifier with rcssmin's rules. */
export function cssmin(css: string, keepBang = false): string {
  const keep: string[] = [];
  const hold = (s: string) => `\u0000${keep.push(s) - 1}\u0000`;
  // protect strings and url(...) first, then comments
  let s = css.replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|url\(\s*(?:"[^"]*"|'[^']*'|[^)]*)\s*\))/g, (m) => hold(m.replace(/^url\(\s*([^"'][^)]*?)\s*\)$/, "url($1)")));
  s = s.replace(/\/\*[\s\S]*?(\*\/|$)/g, (m) => (keepBang && m.startsWith("/*!") ? hold(m) : " "));
  s = s.replace(/\s+/g, " ");
  s = s.replace(/\s*([{};:,>~])\s*/g, "$1");
  s = s.replace(/\s*\+\s*(?=[^{}]*\{)/g, "+");
  s = s.replace(/;+}/g, "}");
  s = s.replace(/\(\s+/g, "(").replace(/\s+\)/g, ")");
  s = s.replace(/[^{}]+\{\}/g, "");
  s = s.replace(/^\s+|\s+$/g, "");
  return s.replace(/\u0000(\d+)\u0000/g, (_m, i) => keep[Number(i)]);
}

export { Unterminated };
