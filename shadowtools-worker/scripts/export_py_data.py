"""Export pure-data tables from a worker module to JSON for the browser (CLIENT_SIDE) ports, so both sides share the exact same data.

Usage (from shadowtools-worker/):
    python scripts/export_py_data.py <module> <out.json> NAME [NAME ...]
Example:
    python scripts/export_py_data.py app.tools.unit_data ../shadowtools-frontend/src/tools/client/units/unit-data.json U INGREDIENTS PAPER
Tuples become lists; dict keys stay in their Python order."""
from __future__ import annotations

import importlib
import json
import sys
from decimal import Decimal
from fractions import Fraction
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


def plain(v):
    if isinstance(v, dict):
        return {str(k): plain(x) for k, x in v.items()}
    if isinstance(v, (list, tuple, set, frozenset)):
        return [plain(x) for x in v]
    if isinstance(v, (Decimal, Fraction)):
        return str(v)
    return v


def main(module: str, out: str, names: list[str]) -> None:
    mod = importlib.import_module(module)
    data = {n: plain(getattr(mod, n)) for n in names}
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    Path(out).write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {', '.join(names)} from {module} to {out}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], sys.argv[3:])
