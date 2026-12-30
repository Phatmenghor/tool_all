#!/usr/bin/env bash
# The checks that cannot run on the Windows work PC: everything that compiles or runs Java.
#   bash scripts/verify-mac.sh
# Needs (macOS, once):  brew install openjdk@25 maven node@24 && brew install --cask docker   (then start Docker Desktop)
# Every suite runs even when an earlier one fails; the summary at the end lists each result.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1

case "$(uname -s)" in
  Darwin | Linux) ;;
  *) echo "Refused: Java must not run on the Windows work PC. Run this on the Mac." >&2; exit 1 ;;
esac
# WSL reports Linux but runs on the Windows computer
if grep -qi microsoft /proc/version 2>/dev/null; then
  echo "Refused: this is WSL on a Windows computer. Run this on the Mac." >&2
  exit 1
fi

missing=()
for c in java javac mvn node npm docker git; do command -v "$c" >/dev/null || missing+=("$c"); done
if [ ${#missing[@]} -gt 0 ]; then
  echo "Missing: ${missing[*]}. Install them (see the top of this script) and run again." >&2
  exit 1
fi
java -version 2>&1 | head -1
docker info >/dev/null 2>&1 || { echo "Docker is not running: start Docker Desktop first." >&2; exit 1; }

LOG=$(mktemp -d)
summary=()
run() { # run <name> <command...>
  local name=$1
  shift
  echo "==> $name"
  if "$@" >"$LOG/$name.log" 2>&1; then summary+=("PASS  $name"); else summary+=("FAIL  $name  (log: $LOG/$name.log)"); fi
}

# 1. frontend engine tests that call Java
run frontend-install bash -c 'cd learning-mode/frontend && npm ci --no-audit --no-fund'
run frontend-java-tests bash -c 'cd learning-mode/frontend && npx vitest run --maxWorkers=2 $(grep -rlE "\b(javac?|keytool)\b" src --include="*.test.ts")'

# 2. backends (the main one in its own build folder, through the shared lock)
run backend-shadowtools bash scripts/test-backend.sh
for dir in learning-mode/free-api movie/backend resource-storage; do
  [ -f "$dir/pom.xml" ] && run "backend-$(echo "$dir" | tr / -)" bash scripts/with-lock.sh backend-test -- mvn -q -f "$dir/pom.xml" test
done

echo
printf '%s\n' "${summary[@]}"
case "${summary[*]}" in *FAIL*) exit 1 ;; esac
