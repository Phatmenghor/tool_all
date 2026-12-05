"""Calculator Tools - maths (6): scientific-calculator, percentage-calculator, fraction-ratio-calculator, average-statistics-calculator,
prime-gcd-lcm-calculator, quadratic-equation-solver.

The scientific calculator NEVER uses eval() or exec(): the text is parsed with ast.parse(mode="eval") and walked by our own evaluator that only
knows numbers, + - * / // % **, the constants pi/e/tau and a short list of maths functions. Attribute access, subscripts, lambdas, strings,
comprehensions, keyword arguments and every other node are refused. Length, depth, node count, exponent size and integer size are all capped."""
from __future__ import annotations

import ast
import math
import re
import secrets  # noqa: F401  (kept for parity with the other calculator modules)
import time
from decimal import Decimal, localcontext
from fractions import Fraction

from ..errors import ToolError
from ..options import Opts
from . import calc_common as cc

# ------------------------------------------------------------------------------------------------------------------------ scientific
MAX_EXPR_LEN, MAX_DEPTH, MAX_NODES = 500, 40, 250
MAX_BITS = 14_000                # largest whole number we keep (about 4,200 digits)
MAX_FLOAT_EXP = 10_000           # |exponent| limit for decimal powers
MAX_FACT = 1_500

_CONST = {"pi": math.pi, "e": math.e, "tau": math.tau}
_BIN = (ast.Add, ast.Sub, ast.Mult, ast.Div, ast.FloorDiv, ast.Mod, ast.Pow)
_UNARY = (ast.UAdd, ast.USub)


def _bad(msg: str) -> ToolError:
    return ToolError("INVALID_EXPRESSION", msg, 422)


def _big() -> ToolError:
    return ToolError("NUMBER_TOO_LARGE", "The result is too large to calculate safely. Try smaller numbers or exponents.", 422)


def _guard(v):
    if isinstance(v, bool) or isinstance(v, complex):
        raise _bad("Only real numbers are supported (for example sqrt of a negative number is not allowed).")
    if isinstance(v, int):
        if v.bit_length() > MAX_BITS:
            raise _big()
        return v
    if isinstance(v, float):
        if not math.isfinite(v):
            raise _big()
        return v
    raise _bad("Unsupported value.")


def _pow(a, b):
    if isinstance(a, int) and isinstance(b, int) and b >= 0:
        if a in (0, 1, -1):
            return a ** b
        if b * max(1, abs(a).bit_length()) > MAX_BITS:
            raise _big()
        return a ** b
    if abs(b) > MAX_FLOAT_EXP:
        raise _big()
    if a == 0 and b < 0:
        raise ToolError("DIVISION_BY_ZERO", "0 cannot be raised to a negative power (that is a division by zero).", 422)
    try:
        r = float(a) ** float(b)
    except OverflowError:
        raise _big() from None
    except ZeroDivisionError:
        raise ToolError("DIVISION_BY_ZERO", "Division by zero.", 422) from None
    if isinstance(r, complex):
        raise _bad("A negative number raised to a fractional power has no real answer.")
    return r


def _int_arg(x, name):
    if isinstance(x, float):
        if x != int(x):
            raise _bad(f"{name} needs whole numbers.")
        x = int(x)
    return x


def _factorial(x):
    n = _int_arg(x, "factorial")
    if n < 0:
        raise _bad("Factorial needs a number that is 0 or more.")
    if n > MAX_FACT:
        raise _big()
    return math.factorial(n)


def _comb(n, k):
    n, k = _int_arg(n, "comb"), _int_arg(k, "comb")
    if n < 0 or k < 0:
        raise _bad("comb(n, k) needs whole numbers that are 0 or more.")
    if n > 5000:
        raise _big()
    return math.comb(n, k)


def _perm(n, k):
    n, k = _int_arg(n, "perm"), _int_arg(k, "perm")
    if n < 0 or k < 0:
        raise _bad("perm(n, k) needs whole numbers that are 0 or more.")
    if n > 2000:
        raise _big()
    return math.perm(n, k)


def _log(x, base=None):
    if x <= 0:
        raise _bad("A logarithm needs a number greater than 0.")
    if base is None:
        return math.log(x)
    if base <= 0 or base == 1:
        raise _bad("A logarithm base must be greater than 0 and not 1.")
    return math.log(x) / math.log(base)


def _round(x, nd=0):
    nd = _int_arg(nd, "round")
    if not -15 <= nd <= 15:
        raise _bad("round(x, digits) needs digits between -15 and 15.")
    return round(x, nd) if nd else int(round(x))


def _sqrt(x):
    if x < 0:
        raise _bad("The square root of a negative number is not a real number.")
    return math.sqrt(x)


def _cbrt(x):
    return math.copysign(abs(x) ** (1 / 3), x)


def _fns(angle: str):
    d = angle == "deg"
    tr = (lambda x: math.radians(x)) if d else (lambda x: x)
    fr = (lambda x: math.degrees(x)) if d else (lambda x: x)

    def dom(f, lo, hi, nm):
        def g(x):
            if not lo <= x <= hi:
                raise _bad(f"{nm} needs a number between {lo} and {hi}.")
            return fr(f(x))
        return g

    def tan(x):
        r = math.tan(tr(x))
        return r

    return {
        "sin": (lambda x: math.sin(tr(x)), 1, 1), "cos": (lambda x: math.cos(tr(x)), 1, 1), "tan": (tan, 1, 1),
        "asin": (dom(math.asin, -1, 1, "asin"), 1, 1), "acos": (dom(math.acos, -1, 1, "acos"), 1, 1), "atan": (lambda x: fr(math.atan(x)), 1, 1),
        "sinh": (lambda x: math.sinh(x) if abs(x) < 700 else (_ for _ in ()).throw(_big()), 1, 1),
        "cosh": (lambda x: math.cosh(x) if abs(x) < 700 else (_ for _ in ()).throw(_big()), 1, 1), "tanh": (math.tanh, 1, 1),
        "sqrt": (_sqrt, 1, 1), "cbrt": (_cbrt, 1, 1), "exp": (lambda x: math.exp(x) if x < 700 else (_ for _ in ()).throw(_big()), 1, 1),
        "ln": (_log, 1, 1), "log": (_log, 1, 2), "log10": (lambda x: _log(x, 10), 1, 1), "log2": (lambda x: _log(x, 2), 1, 1),
        "abs": (abs, 1, 1), "floor": (lambda x: math.floor(x), 1, 1), "ceil": (lambda x: math.ceil(x), 1, 1), "round": (_round, 1, 2),
        "trunc": (lambda x: math.trunc(x), 1, 1), "sign": (lambda x: (x > 0) - (x < 0), 1, 1),
        "fact": (_factorial, 1, 1), "factorial": (_factorial, 1, 1), "comb": (_comb, 2, 2), "perm": (_perm, 2, 2),
        "gcd": (lambda a, b: math.gcd(_int_arg(a, "gcd"), _int_arg(b, "gcd")), 2, 2),
        "lcm": (lambda a, b: math.lcm(_int_arg(a, "lcm"), _int_arg(b, "lcm")), 2, 2),
        "pow": (_pow, 2, 2), "min": (min, 2, 8), "max": (max, 2, 8), "hypot": (math.hypot, 2, 2),
        "radians": (math.radians, 1, 1), "degrees": (math.degrees, 1, 1),
    }


def _walk(node, fns, depth, counter):
    counter[0] += 1
    if counter[0] > MAX_NODES:
        raise _bad(f"The expression is too complicated (more than {MAX_NODES} parts).")
    if depth > MAX_DEPTH:
        raise _bad(f"The expression is nested too deeply (more than {MAX_DEPTH} levels).")
    t = type(node)
    if t is ast.Expression:
        return _walk(node.body, fns, depth + 1, counter)
    if t is ast.Constant:
        v = node.value
        if isinstance(v, bool) or not isinstance(v, (int, float)):
            raise _bad("Only numbers are allowed in the expression.")
        return _guard(v)
    if t is ast.Name:
        if node.id in _CONST:
            return _CONST[node.id]
        raise _bad(f"'{node.id}' is not allowed. You can use the constants pi, e and tau and the listed functions.")
    if t is ast.UnaryOp and isinstance(node.op, _UNARY):
        v = _walk(node.operand, fns, depth + 1, counter)
        return _guard(-v if isinstance(node.op, ast.USub) else +v)
    if t is ast.BinOp and isinstance(node.op, _BIN):
        a = _walk(node.left, fns, depth + 1, counter)
        b = _walk(node.right, fns, depth + 1, counter)
        op = node.op
        try:
            if isinstance(op, ast.Add):
                r = a + b
            elif isinstance(op, ast.Sub):
                r = a - b
            elif isinstance(op, ast.Mult):
                r = a * b
            elif isinstance(op, ast.Div):
                r = a / b
            elif isinstance(op, ast.FloorDiv):
                r = a // b
            elif isinstance(op, ast.Mod):
                r = a % b
            else:
                r = _pow(a, b)
        except ZeroDivisionError:
            raise ToolError("DIVISION_BY_ZERO", "Division by zero: the divisor in your expression is 0.", 422) from None
        except OverflowError:
            raise _big() from None
        return _guard(r)
    if t is ast.Call:
        if not isinstance(node.func, ast.Name) or node.func.id not in fns:
            raise _bad("Only the listed maths functions can be used, for example sqrt(16) or sin(30).")
        if node.keywords:
            raise _bad("Named arguments are not allowed.")
        f, lo, hi = fns[node.func.id]
        if not lo <= len(node.args) <= hi:
            raise _bad(f"{node.func.id}() needs {lo if lo == hi else f'{lo} to {hi}'} number(s).")
        args = [_walk(a, fns, depth + 1, counter) for a in node.args]
        try:
            return _guard(f(*args))
        except ZeroDivisionError:
            raise ToolError("DIVISION_BY_ZERO", "Division by zero.", 422) from None
        except OverflowError:
            raise _big() from None
        except ValueError:
            raise _bad(f"{node.func.id}() cannot be calculated for that number.") from None
    raise _bad("That part of the expression is not allowed. Use numbers, + - * / ^ %, brackets, pi, e and the listed functions only.")


def safe_eval(expr: str, angle: str = "deg"):
    """Evaluate `expr` with the allow-list evaluator. No eval()/exec() anywhere."""
    s = expr.strip()
    if not s:
        raise ToolError("MISSING_OPTION", "Please type an expression, for example (12 + 8) * 3 / 4.")
    if len(s) > MAX_EXPR_LEN:
        raise _bad(f"The expression is too long (the limit is {MAX_EXPR_LEN} characters).")
    s = s.replace("^", "**").replace("×", "*").replace("÷", "/").replace("−", "-")
    if "__" in s or any(ch in s for ch in "[]{}'\"`;:\\@#$&|~=<>!"):
        raise _bad("That expression contains characters that are not allowed.")
    try:
        tree = ast.parse(s, mode="eval")
    except SyntaxError:
        raise _bad("That is not a valid calculation. Check the brackets and operators.") from None
    except (RecursionError, MemoryError, ValueError):
        raise _bad("The expression is too complicated.") from None
    try:
        return _walk(tree, _fns(angle), 0, [0])
    except RecursionError:
        raise _bad("The expression is nested too deeply.") from None


def _show(v) -> str:
    if isinstance(v, int):
        s = str(abs(v))
        if len(s) <= 60:
            return str(v)
        return f"{'-' if v < 0 else ''}{s[0]}.{s[1:13]}e+{len(s) - 1}"
    if abs(v) < 1e-12:
        return "0"
    return f"{v:.12g}"


def scientific_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    expr = o.str("expression", required=True, max_len=2000) or ""
    angle = cc.choice(o, "angle", ("deg", "rad"), "deg")
    v = safe_eval(expr, angle)
    return cc.report("scientific-calculator", {"expression": expr.strip(), "angleUnit": "degrees" if angle == "deg" else "radians",
                                               "answer": _show(v), "isWholeNumber": isinstance(v, int) or float(v).is_integer()}, limits)


# --------------------------------------------------------------------------------------------------------------------------- percentage
def percentage_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    mode = cc.choice(o, "mode", ("percentOf", "whatPercent", "change", "increase", "decrease", "reverse"), "percentOf")
    a = cc.need(cc.dec(o, "valueA", label="the first number"), "the first number")
    b = cc.need(cc.dec(o, "valueB", label="the second number"), "the second number")
    hundred = Decimal(100)
    if mode == "percentOf":
        r, f, unit = a * b / hundred, f"{cc.plain(a)}% of {cc.plain(b)}", ""
    elif mode == "whatPercent":
        r, f, unit = cc.div(a, b, "the second number") * hundred, f"{cc.plain(a)} is what % of {cc.plain(b)}", "%"
    elif mode == "change":
        r, f, unit = cc.div(b - a, abs(a), "the starting number") * hundred, f"change from {cc.plain(a)} to {cc.plain(b)}", "%"
    elif mode == "increase":
        r, f, unit = b * (1 + a / hundred), f"{cc.plain(b)} increased by {cc.plain(a)}%", ""
    elif mode == "decrease":
        r, f, unit = b * (1 - a / hundred), f"{cc.plain(b)} decreased by {cc.plain(a)}%", ""
    else:
        r, f, unit = cc.div(a * hundred, b, "the percentage"), f"{cc.plain(a)} is {cc.plain(b)}% of what number", ""
    out = {"question": f, "answer": cc.plain(r, 6) + unit, "resultValue": cc.num(r, 6)}
    if mode in ("increase", "decrease"):
        out["difference"] = cc.num(r - b, 6)
    if mode == "change":
        out["direction"] = "increase" if b > a else "decrease" if b < a else "no change"
        out["difference"] = cc.num(b - a, 6)
    return cc.report("percentage-calculator", out, limits)


# ------------------------------------------------------------------------------------------------------------------------------ fractions
_FR = re.compile(r"^\s*([+-]?)(?:(\d{1,30})\s+(\d{1,30})\s*/\s*(\d{1,30})|(\d{1,30})\s*/\s*(\d{1,30})|(\d{1,30}(?:\.\d{1,30})?|\.\d{1,30}))\s*$")


def parse_fraction(text: str, label: str) -> Fraction:
    m = _FR.match(text or "")
    if not m:
        raise ToolError("INVALID_OPTION", f"{label} must look like 3/4, 1 1/2, 2 or 0.75.", 422)
    sign = -1 if m.group(1) == "-" else 1
    if m.group(2) is not None:
        den = int(m.group(4))
        if den == 0:
            raise ToolError("DIVISION_BY_ZERO", f"{label} has a denominator of 0.", 422)
        return sign * (int(m.group(2)) + Fraction(int(m.group(3)), den))
    if m.group(5) is not None:
        den = int(m.group(6))
        if den == 0:
            raise ToolError("DIVISION_BY_ZERO", f"{label} has a denominator of 0.", 422)
        return sign * Fraction(int(m.group(5)), den)
    return sign * Fraction(m.group(7))


def _fstr(f: Fraction) -> str:
    return str(f.numerator) if f.denominator == 1 else f"{f.numerator}/{f.denominator}"


def _mixed(f: Fraction) -> str:
    n, d = abs(f.numerator), f.denominator
    if d == 1 or n < d:
        return _fstr(f)
    w, r = divmod(n, d)
    return f"{'-' if f < 0 else ''}{w} {r}/{d}" if r else f"{'-' if f < 0 else ''}{w}"


def _decimal_text(f: Fraction, max_digits: int = 60) -> tuple[str, str]:
    """(rounded decimal text, repeating notation such as 0.(3)) by long division."""
    neg = f < 0
    n, d = abs(f.numerator), f.denominator
    whole, rem = divmod(n, d)
    digits, seen = [], {}
    while rem and rem not in seen and len(digits) < max_digits:
        seen[rem] = len(digits)
        rem *= 10
        digits.append(str(rem // d))
        rem %= d
    sign = "-" if neg else ""
    if not rem:
        txt = f"{sign}{whole}" + ("." + "".join(digits) if digits else "")
        return txt, txt
    if rem in seen:
        i = seen[rem]
        rep = f"{sign}{whole}." + "".join(digits[:i]) + "(" + "".join(digits[i:]) + ")"
        return f"{sign}{whole}." + "".join((digits * 3)[:12]), rep
    txt = f"{sign}{whole}." + "".join(digits[:12])
    return txt, txt + "…"


def _frac_out(f: Fraction) -> dict:
    dec_txt, rep = _decimal_text(f)
    return {"result": _fstr(f), "asMixedNumber": _mixed(f), "asDecimal": dec_txt, "decimalPattern": rep,
            "asPercent": cc.plain(Decimal(f.numerator) / Decimal(f.denominator) * 100, 6) + "%"}


def fraction_ratio_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    mode = cc.choice(o, "mode", ("add", "subtract", "multiply", "divide", "simplify", "toDecimal", "fromDecimal", "ratioSimplify", "ratioSplit"), "add")
    if mode in ("ratioSimplify", "ratioSplit"):
        raw = (o.str("ratio", "", max_len=200) or "").strip()
        if not raw:
            raise ToolError("MISSING_OPTION", "Please enter a ratio such as 12:18 or 2:3:5.", 422)
        terms = [t for t in re.split(r"\s*[:/,;]\s*|\s+", raw) if t]
        if not 2 <= len(terms) <= 10:
            raise ToolError("INVALID_OPTION", "A ratio needs 2 to 10 numbers, for example 12:18:30.", 422)
        fr = [parse_fraction(t, "Each ratio part") for t in terms]
        if any(x < 0 for x in fr):
            raise ToolError("INVALID_RANGE", "Ratio parts cannot be negative.", 422)
        lcm = math.lcm(*[x.denominator for x in fr])
        ints = [int(x * lcm) for x in fr]
        g = math.gcd(*ints) or 1
        simple = [i // g for i in ints]
        out = {"ratio": ":".join(map(str, simple)), "divisor": g, "parts": len(simple)}
        if mode == "ratioSplit":
            total = cc.need(cc.dec(o, "total", label="the total to split", nonneg=True), "the total to split")
            s = sum(simple)
            if s == 0:
                raise ToolError("DIVISION_BY_ZERO", "The ratio parts add up to 0, so nothing can be split.", 422)
            shares = [cc.q2(total * Decimal(p) / Decimal(s)) for p in simple]
            out["total"] = cc.money(total)
            out["shares"] = [{"part": i + 1, "ratio": p, "share": cc.money(sh), "percent": cc.pct(Decimal(p) / Decimal(s) * 100)} for i, (p, sh) in enumerate(zip(simple, shares))]
        return cc.report("fraction-ratio-calculator", out, limits)
    if mode == "fromDecimal":
        d = cc.need(cc.dec(o, "decimal", label="the decimal"), "the decimal")
        return cc.report("fraction-ratio-calculator", {"input": cc.plain(d, 12), **_frac_out(Fraction(d))}, limits)
    a = parse_fraction(o.str("fractionA", "", max_len=80) or "", "The first fraction") if (o.str("fractionA", "") or "").strip() else None
    if a is None:
        raise ToolError("MISSING_OPTION", "Please enter the first fraction, for example 3/4.", 422)
    if mode in ("simplify", "toDecimal"):
        return cc.report("fraction-ratio-calculator", {"input": (o.str("fractionA") or "").strip(), **_frac_out(a)}, limits)
    if not (o.str("fractionB", "") or "").strip():
        raise ToolError("MISSING_OPTION", "Please enter the second fraction, for example 1/2.", 422)
    b = parse_fraction(o.str("fractionB", "", max_len=80) or "", "The second fraction")
    if mode == "add":
        r, sym = a + b, "+"
    elif mode == "subtract":
        r, sym = a - b, "-"
    elif mode == "multiply":
        r, sym = a * b, "×"
    else:
        if b == 0:
            raise ToolError("DIVISION_BY_ZERO", "You cannot divide by 0.", 422)
        r, sym = a / b, "÷"
    return cc.report("fraction-ratio-calculator", {"calculation": f"{_fstr(a)} {sym} {_fstr(b)}", **_frac_out(r)}, limits)


# ------------------------------------------------------------------------------------------------------------------------------ statistics
MAX_NUMBERS = 10_000


def numbers_in(o: Opts, name: str, label: str, *, minimum: int = 1, maximum: int = MAX_NUMBERS) -> list[Decimal]:
    raw = o.str(name, "", max_len=400_000) or ""
    toks = [t for t in re.split(r"[\s,;]+", raw.strip()) if t]
    if len(toks) < minimum:
        raise ToolError("MISSING_OPTION", f"Please enter {label}" + (f" (at least {minimum})." if minimum > 1 else "."), 422)
    if len(toks) > maximum:
        raise ToolError("INVALID_RANGE", f"Please enter at most {maximum:,} numbers (you entered {len(toks):,}).", 422)
    out = []
    for t in toks:
        out.append(cc.dec(Opts({"x": t}), "x", label=f"'{t[:20]}'", required=True))  # type: ignore[arg-type]
    return out  # type: ignore[return-value]


def _quantile(s: list[Decimal], p: Decimal) -> Decimal:
    if len(s) == 1:
        return s[0]
    pos = (len(s) - 1) * p
    lo = int(pos)
    frac = pos - lo
    return s[lo] if lo + 1 >= len(s) else s[lo] + (s[lo + 1] - s[lo]) * frac


def average_statistics_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    xs = numbers_in(o, "numbers", "your numbers")
    n = len(xs)
    s = sorted(xs)
    with localcontext() as ctx:
        ctx.prec = 40
        total = sum(xs, Decimal(0))
        mean = total / n
        med = _quantile(s, Decimal("0.5"))
        ss = sum(((x - mean) ** 2 for x in xs), Decimal(0))
        pvar = ss / n
        svar = ss / (n - 1) if n > 1 else None
        counts: dict[Decimal, int] = {}
        for x in xs:
            counts[x] = counts.get(x, 0) + 1
        top = max(counts.values())
        modes = [k for k, v in sorted(counts.items()) if v == top] if top > 1 else []
        q1, q3 = _quantile(s, Decimal("0.25")), _quantile(s, Decimal("0.75"))
        out = {"count": n, "sum": cc.num(total, 8), "mean": cc.num(mean, 8), "median": cc.num(med, 8),
               "mode": ", ".join(cc.plain(m) for m in modes[:20]) if modes else "none (every value is different)",
               "min": cc.num(s[0]), "max": cc.num(s[-1]), "range": cc.num(s[-1] - s[0], 8),
               "populationVariance": cc.num(pvar, 8), "populationStdDev": cc.num(pvar.sqrt(), 8),
               "sampleVariance": cc.num(svar, 8) if svar is not None else None, "sampleStdDev": cc.num(svar.sqrt(), 8) if svar is not None else None,
               "q1": cc.num(q1, 8), "q3": cc.num(q3, 8), "iqr": cc.num(q3 - q1, 8)}
        out["geometricMean"] = cc.num((sum((x.ln() for x in xs), Decimal(0)) / n).exp(), 8) if all(x > 0 for x in xs) else None
        out["harmonicMean"] = cc.num(n / sum((1 / x for x in xs), Decimal(0)), 8) if all(x > 0 for x in xs) else None
    out = {k: v for k, v in out.items() if v is not None}
    freq = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[:20]
    out["frequency"] = [{"value": cc.plain(k), "times": v, "percent": cc.pct(Decimal(v) * 100 / n)} for k, v in freq]
    return cc.report("average-statistics-calculator", out, limits)


# --------------------------------------------------------------------------------------------------------------------------------- primes
MAX_PRIME_N = 10 ** 18
_SMALL = (2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37)


def is_prime(n: int) -> bool:
    if n < 2:
        return False
    for p in _SMALL:
        if n % p == 0:
            return n == p
    d, r = n - 1, 0
    while d % 2 == 0:
        d //= 2
        r += 1
    for a in _SMALL:
        x = pow(a, d, n)
        if x in (1, n - 1):
            continue
        for _ in range(r - 1):
            x = x * x % n
            if x == n - 1:
                break
        else:
            return False
    return True


def _rho(n: int, deadline: float) -> int:
    if n % 2 == 0:
        return 2
    c = 1
    while True:
        x = y = 2
        d = 1
        it = 0
        while d == 1:
            x = (x * x + c) % n
            y = (y * y + c) % n
            y = (y * y + c) % n
            d = math.gcd(abs(x - y), n)
            it += 1
            if it % 2048 == 0 and time.monotonic() > deadline:
                raise ToolError("NUMBER_TOO_LARGE", "This number is too hard to factor quickly. Try a smaller number.", 422)
        if d != n:
            return d
        c += 1


def factorize(n: int) -> dict[int, int]:
    deadline = time.monotonic() + 3.0
    f: dict[int, int] = {}
    for p in (2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37):
        while n % p == 0:
            f[p] = f.get(p, 0) + 1
            n //= p
    p = 41
    while p < 20_000 and p * p <= n:
        while n % p == 0:
            f[p] = f.get(p, 0) + 1
            n //= p
        p += 2
    stack = [n] if n > 1 else []
    while stack:
        m = stack.pop()
        if m == 1:
            continue
        if is_prime(m):
            f[m] = f.get(m, 0) + 1
            continue
        d = _rho(m, deadline)
        stack += [d, m // d]
    return dict(sorted(f.items()))


def _int_in(o: Opts, name: str, label: str, hi: int = MAX_PRIME_N, lo: int = 1) -> int:
    d = cc.need(cc.dec(o, name, label=label, integer=True, cap=10 ** 19), label)
    n = int(d)
    if n > hi:
        raise ToolError("NUMBER_TOO_LARGE", f"{label[:1].upper() + label[1:]} is too large. The limit is {hi:,}.", 422)
    if n < lo:
        raise ToolError("INVALID_RANGE", f"{label[:1].upper() + label[1:]} must be {lo:,} or more.", 422)
    return n


def _power_text(f: dict[int, int]) -> str:
    return " × ".join(f"{p}^{e}" if e > 1 else str(p) for p, e in f.items())


def prime_gcd_lcm_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    mode = cc.choice(o, "mode", ("primeCheck", "factorize", "gcdLcm", "primesUpTo", "divisors"), "primeCheck")
    if mode == "gcdLcm":
        xs = numbers_in(o, "numbers", "two or more whole numbers", minimum=2, maximum=20)
        ints = []
        for x in xs:
            if x != x.to_integral_value() or x <= 0 or x > MAX_PRIME_N:
                raise ToolError("INVALID_RANGE", f"Each number must be a whole number from 1 to {MAX_PRIME_N:,}.", 422)
            ints.append(int(x))
        g = math.gcd(*ints)
        l = math.lcm(*ints)
        return cc.report("prime-gcd-lcm-calculator", {"numbers": ", ".join(map(str, ints)), "gcd": g, "lcm": str(l), "coprime": g == 1}, limits)
    if mode == "primesUpTo":
        n = _int_in(o, "number", "the limit", hi=1_000_000, lo=2)
        sieve = bytearray([1]) * (n + 1)
        sieve[0:2] = b"\x00\x00"
        for i in range(2, int(n ** 0.5) + 1):
            if sieve[i]:
                sieve[i * i::i] = bytearray(len(range(i * i, n + 1, i)))
        ps = [i for i in range(n + 1) if sieve[i]]
        shown = ps[:2000]
        return cc.report("prime-gcd-lcm-calculator", {"upTo": n, "primeCount": len(ps), "largestPrime": ps[-1], "primes": ", ".join(map(str, shown)) + (" …" if len(ps) > len(shown) else ""),
                                                      "shown": len(shown)}, limits)
    if mode == "divisors":
        n = _int_in(o, "number", "the number", hi=10 ** 12)
        f = factorize(n)
        divs = [1]
        for p, e in f.items():
            divs = [d * p ** k for d in divs for k in range(e + 1)]
        divs.sort()
        return cc.report("prime-gcd-lcm-calculator", {"number": n, "divisorCount": len(divs), "sumOfDivisors": sum(divs), "primeFactors": _power_text(f) or "1",
                                                      "divisors": ", ".join(map(str, divs[:2000])) + (" …" if len(divs) > 2000 else "")}, limits)
    n = _int_in(o, "number", "the number", lo=1 if mode == "factorize" else 0)
    if mode == "factorize":
        f = factorize(n) if n > 1 else {}
        return cc.report("prime-gcd-lcm-calculator", {"number": n, "isPrime": is_prime(n), "primeFactors": _power_text(f) or "1 has no prime factors",
                                                      "distinctPrimes": len(f), "factorsTable": [{"prime": p, "power": e} for p, e in f.items()]}, limits)
    nxt = n + 1
    while not is_prime(nxt):
        nxt += 1
    prv = n - 1
    while prv >= 2 and not is_prime(prv):
        prv -= 1
    out = {"number": n, "isPrime": is_prime(n), "nextPrime": nxt, "previousPrime": prv if prv >= 2 else "none"}
    if n >= 2 and not out["isPrime"]:
        out["smallestFactor"] = next(iter(factorize(n)))
    return cc.report("prime-gcd-lcm-calculator", out, limits)


# ------------------------------------------------------------------------------------------------------------------------------- quadratic
def _cplx(re_: Decimal, im: Decimal) -> str:
    sign = "+" if im >= 0 else "-"
    r = cc.plain(re_, 8)
    return f"{r} {sign} {cc.plain(abs(im), 8)}i"


def quadratic_equation_solver(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    a = cc.need(cc.dec(o, "a", label="a (the number with x²)"), "a")
    b = cc.dec(o, "b", label="b", default=0) or Decimal(0)
    c = cc.dec(o, "c", label="c", default=0) or Decimal(0)
    if a == 0:
        raise ToolError("INVALID_RANGE", "a cannot be 0. With a = 0 the equation is a straight line, not a quadratic.", 422)
    with localcontext() as ctx:
        ctx.prec = 40
        disc = b * b - 4 * a * c
        vx = -b / (2 * a)
        vy = a * vx * vx + b * vx + c
        if disc > 0:
            sq = disc.sqrt()
            qv = -(b + sq) / 2 if b >= 0 else -(b - sq) / 2
            r1, r2 = qv / a, (c / qv if qv != 0 else (-b + sq) / (2 * a))
            r1, r2 = sorted((r1, r2))
            kind, x1, x2 = "two different real roots", cc.plain(r1, 10), cc.plain(r2, 10)
        elif disc == 0:
            kind, x1, x2 = "one repeated real root", cc.plain(vx, 10), cc.plain(vx, 10)
        else:
            im = (-disc).sqrt() / (2 * abs(a))
            kind, x1, x2 = "two complex roots", _cplx(vx, im), _cplx(vx, -im)
    return cc.report("quadratic-equation-solver", {"equation": f"{cc.plain(a)}x² + {cc.plain(b)}x + {cc.plain(c)} = 0", "discriminant": cc.num(disc, 10), "rootType": kind,
                                                   "x1": x1, "x2": x2, "vertexX": cc.num(vx, 10), "vertexY": cc.num(vy, 10), "axisOfSymmetry": f"x = {cc.plain(vx, 10)}",
                                                   "yIntercept": cc.num(c), "opens": "upwards (minimum)" if a > 0 else "downwards (maximum)"}, limits)
