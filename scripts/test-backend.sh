#!/usr/bin/env bash
# Backend tests in their own build folder (target-cli), so an IDE rebuilding target/ cannot delete files mid-run.
#   bash scripts/test-backend.sh [extra mvn arguments]
# Bank-managed PC: antivirus raised security incidents on compiled test classes. No Java on this host.
case "$(uname -s 2>/dev/null)" in MINGW*|MSYS*|CYGWIN*) IS_WINDOWS=1;; *) IS_WINDOWS=0;; esac
[ "${OS:-}" = "Windows_NT" ] && IS_WINDOWS=1
if [ "$IS_WINDOWS" = 1 ]; then
  echo "Refused: backend tests are banned on Windows (bank antivirus flags compiled test classes). Run them on the MacBook." >&2
  exit 1
fi
if [ "$(hostname)" = "GIT-MENGHOR" ]; then
  echo "Refused: do not compile or run Java on GIT-MENGHOR (antivirus incident INC-306747). Use another machine or CI." >&2
  exit 1
fi
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)/learning-mode/backend" || exit 1
exec bash ../../scripts/with-lock.sh backend-test -- mvn -Dapp.build.dir=target-cli -q clean test "$@"
