#!/usr/bin/env bash
# Rebuilds the verification workbook. REPORT_PYTHON may point to any Python with openpyxl.
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)" || exit 1
PY="${REPORT_PYTHON:-$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3}"
exec "$PY" -I scripts/report/build_report.py
