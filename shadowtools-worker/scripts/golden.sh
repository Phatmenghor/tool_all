#!/usr/bin/env bash
# Regenerate one category's golden answers for the browser parity tests.
#   scripts/golden.sh <category> <frontend-folder>      e.g.  scripts/golden.sh date-time-tools datetime
set -euo pipefail
cd "$(dirname "$0")/.."
cat="$1"
dir="../shadowtools-frontend/src/tools/client/$2/__tests__"
mkdir -p "$dir"
py=.venv/Scripts/python.exe
[ -x "$py" ] || py=.venv/bin/python
extra=()
[ -f "$dir/extra-cases.json" ] && extra=(--extra "$dir/extra-cases.json")
"$py" -W ignore scripts/export_client_golden.py --category "../shadowtools-backend/src/main/resources/catalog/$cat.json" "$dir/golden.json" "${extra[@]}" 2>&1 | grep -v Warning || true
