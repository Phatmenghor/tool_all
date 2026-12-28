#!/usr/bin/env bash
# Rebuilds the verification workbook. REPORT_PYTHON may point to any Python with openpyxl.
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)" || exit 1
PY="${REPORT_PYTHON:-$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3}"
[ -x "$PY" ] || PY=python
exec "$PY" -I -X utf8 scripts/report/build_report.py  # -X: Windows would read the evidence as cp1252
