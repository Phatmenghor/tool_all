#!/usr/bin/env bash
# Backend tests in their own build folder (target-cli), so an IDE rebuilding target/ cannot delete files mid-run.
#   bash scripts/test-backend.sh [extra mvn arguments]
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)/shadowtools/backend" || exit 1
exec bash ../../scripts/with-lock.sh backend-test -- mvn -Dapp.build.dir=target-cli -q clean test "$@"
