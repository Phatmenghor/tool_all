#!/usr/bin/env bash
# Run both end-to-end suites (categories 1-19 and 20-38) inside a throwaway Docker container. Nothing is installed on
# the host OS: the runner image carries Python, every library the suites import, and ffprobe for media checks.
#
# Usage: bash test-suite/run_docker_all.sh [--reuse | --fresh] [-- extra args for both runners, e.g. --only merge-pdf]
#
#   (default)  auto: if a backend (8081) and worker (8090) already answer /health, reuse them; otherwise start the
#              stack with docker compose. A port that is taken but not healthy aborts instead of clashing.
#   --reuse    never start or rebuild anything: use the stack already running on 8081/8090 (e.g. backend/worker
#              started from a terminal or as standalone containers). Fails fast if either is not healthy.
#   --fresh    always (re)build and start postgres, redis, worker (with LibreOffice) and backend via docker compose.
#
# Environment: WORKER_API_KEY (else read from the root .env), BACKEND_PORT (8081), WORKER_PORT (8090),
#              WORKERS (parallel tools per suite, default 6), E2E_IMAGE (runner image tag, default shadowtools-e2e:latest).
set -euo pipefail
cd "$(dirname "$0")/.."

MODE=auto
while [ $# -gt 0 ]; do
  case "$1" in
    --reuse) MODE=reuse; shift ;;
    --fresh) MODE=fresh; shift ;;
    --) shift; break ;;
    *) break ;;
  esac
done
RUNNER_ARGS=("$@")
BP=${BACKEND_PORT:-8081}
WP=${WORKER_PORT:-8090}
IMAGE=${E2E_IMAGE:-shadowtools-e2e:latest}

healthy() { curl -sf -m 5 "$1" >/dev/null 2>&1; }
port_busy() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }
stack_up() { healthy "http://127.0.0.1:$BP/actuator/health" && healthy "http://127.0.0.1:$WP/health"; }

if [ "$MODE" = auto ]; then
  if stack_up; then
    MODE=reuse
  elif port_busy "$BP" || port_busy "$WP"; then
    echo "!! Port $BP or $WP is in use but the service there is not healthy. Stop it, or fix it and use --reuse." >&2
    exit 2
  else
    MODE=fresh
  fi
fi

if [ "$MODE" = fresh ]; then
  [ -f .env ] || { cp .env.example .env; echo "Created .env from .env.example - fill in the secrets, then re-run."; exit 1; }
  OVR=""; case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) OVR="-f docker-compose.windows.yml";; esac
  DC="docker compose -f docker-compose.yml $OVR"
  $DC up -d postgres redis
  INSTALL_LIBREOFFICE=1 $DC build worker
  $DC up -d --build worker backend
  for _ in $(seq 1 60); do stack_up && break; sleep 5; done
fi
stack_up || { echo "!! backend http://127.0.0.1:$BP or worker http://127.0.0.1:$WP is not healthy (mode: $MODE)" >&2; exit 2; }
echo "== Using the running stack (mode: $MODE): backend :$BP, worker :$WP"

KEY=${WORKER_API_KEY:-}
if [ -z "$KEY" ] && [ -f .env ]; then KEY=$(sed -n 's/^WORKER_API_KEY=//p' .env | head -1 | tr -d "\"'"); fi
[ ${#KEY} -ge 32 ] || { echo "!! WORKER_API_KEY (32+ chars) is not set in the environment or .env" >&2; exit 2; }
# The key must be the one the running worker was started with, or every direct worker check fails with 401.
kc=$(curl -s -m 10 -o /dev/null -w '%{http_code}' -H "X-Worker-Key: $KEY" -F tool=__key_check__ "http://127.0.0.1:$WP/v1/process" || true)
[ "$kc" = 404 ] || { echo "!! The worker on :$WP rejects this WORKER_API_KEY (HTTP $kc). Export the key it was started with." >&2; exit 2; }

# Runner image: built once, then cached by Docker. A failed install fails the build (no swallowed errors).
docker build -q -t "$IMAGE" - <<'DOCKERFILE' >/dev/null
FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg curl && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir --disable-pip-version-check \
      httpx pymupdf pillow openpyxl python-docx python-pptx cryptography fonttools lxml pillow-heif segno PyYAML zxing-cpp \
 && python -c "import httpx, pymupdf, PIL, openpyxl, docx, pptx, cryptography, fontTools, lxml, pillow_heif, segno, yaml, zxingcpp"
DOCKERFILE

NET=(--network host); HOST=http://127.0.0.1
if [ "$(uname -s)" = Darwin ] || grep -qiE 'microsoft|mingw|msys' /proc/version 2>/dev/null; then
  NET=(--add-host host.docker.internal:host-gateway); HOST=http://host.docker.internal
fi

# Git Bash on Windows rewrites "/w"-style arguments into C:\Program Files\Git\w; hand docker a Windows path instead.
SRC=$PWD
case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) export MSYS_NO_PATHCONV=1; SRC=$(pwd -W);; esac

rc=0
for half in claude gemini; do
  echo "== $half suite"
  docker run --rm "${NET[@]}" -e WORKER_API_KEY="$KEY" \
    -e SHADOWTOOLS_BACKEND="$HOST:$BP" -e BACKEND_URL="$HOST:$BP" \
    -e SHADOWTOOLS_WORKER="$HOST:$WP" -e WORKER_URL="$HOST:$WP" \
    -v "$SRC":/w -w /w "$IMAGE" \
    python test-suite/run_${half}_tests.py --workers "${WORKERS:-6}" ${RUNNER_ARGS[@]+"${RUNNER_ARGS[@]}"} || { echo "== $half suite exited non-zero"; rc=1; }
done
echo "Reports: test-suite/reports/claude_report.md and gemini_report.md"
exit $rc
