#!/usr/bin/env bash
# Frontend tests in a Linux container, the same on Windows, macOS and Linux. Nothing is installed on the computer.
#   bash scripts/test-frontend.sh [vitest arguments]     e.g.  bash scripts/test-frontend.sh src/components
# WORKERS=2 (default) limits memory use. REPORT_DIR=<folder> also writes results.json there.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
export MSYS_NO_PATHCONV=1 # Git Bash must not rewrite container paths
command -v cygpath >/dev/null && ROOT=$(cygpath -m "$ROOT")
IMAGE=tool_all-frontend-test
if ! docker build --progress=plain -t "$IMAGE" -f "$ROOT/docker/frontend-test.Dockerfile" "$ROOT/docker"; then
  docker image inspect "$IMAGE" >/dev/null 2>&1 || exit 1
  echo "!! Image rebuild failed (network?): using the image built earlier; newly added tools may be missing." >&2
fi

extra=()
if [ -s "$HOME/.tool_all_extra_ca.pem" ]; then # company network that inspects HTTPS
  ca="$HOME/.tool_all_extra_ca.pem"
  command -v cygpath >/dev/null && ca=$(cygpath -m "$ca")
  extra+=(-v "$ca:/extra-ca.pem:ro" -e NODE_EXTRA_CA_CERTS=/extra-ca.pem)
fi
if [ -n "${REPORT_DIR:-}" ]; then
  mkdir -p "$REPORT_DIR"
  dir=$REPORT_DIR
  command -v cygpath >/dev/null && dir=$(cygpath -m "$dir")
  extra+=(-v "$dir:/out")
fi

# The source is copied in (never written back) and node_modules is kept in a volume between runs.
docker run --rm -v "$ROOT:/src:ro" -v tool_all-frontend-test:/work -e WORKERS="${WORKERS:-2}" \
  ${extra[@]+"${extra[@]}"} "$IMAGE" bash -c '
set -euo pipefail
mkdir -p /work/repo && cd /work/repo
find . -mindepth 1 -maxdepth 3 ! -path ./learning-mode ! -path ./learning-mode/frontend ! -path "./learning-mode/frontend/node_modules" -exec rm -rf {} + 2>/dev/null || true
tar -C /src --exclude=node_modules --exclude=.next --exclude=target --exclude=target-cli --exclude=.git \
    --exclude=.env --exclude=./backups --exclude=./data -cf - . | tar -xf -
cd learning-mode/frontend
stamp=$(sha256sum package-lock.json | cut -d" " -f1)
if [ "$(cat node_modules/.lock-stamp 2>/dev/null)" != "$stamp" ]; then
  npm ci --no-audit --no-fund --fetch-retries=5 --fetch-retry-mintimeout=20000
  echo "$stamp" > node_modules/.lock-stamp
fi
report=()
[ -d /out ] && report=(--reporter=default --reporter=json --outputFile.json=/out/results.json)
npx vitest run --maxWorkers="$WORKERS" "${report[@]}" "$@"
' _ "$@"
