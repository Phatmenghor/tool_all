#!/usr/bin/env bash
# Run the documented YAML examples through the browser engines in Node (plus optional --native / --docker checks).
set -euo pipefail
cd "$(dirname "$0")/../learning-mode/frontend"
exec node ../../scripts/verify-yaml-tools.mjs "$@"
