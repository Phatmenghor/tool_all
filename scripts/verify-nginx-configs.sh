#!/usr/bin/env bash
# Verifies every generated nginx config with `nginx -t` in throw-away nginx:<version> containers (one at a time).
# Usage: scripts/verify-nginx-configs.sh [--versions 1.18,1.24,1.26,1.28] [--tools slug,slug] [--keep]
set -euo pipefail
cd "$(dirname "$0")/../learning-mode/frontend"
docker info >/dev/null 2>&1 || { echo "Docker is not running" >&2; exit 2; }
exec node scripts/verify-nginx-configs.mjs "$@"
