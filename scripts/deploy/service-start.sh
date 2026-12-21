#!/usr/bin/env bash
# Build and start the whole project in Docker (creates .env with random secrets the first time).
set -euo pipefail
cd "$(dirname "$0")/../.."
command -v docker >/dev/null || { echo "!! Docker is not installed or not running" >&2; exit 1; }
if [ ! -f .env ]; then
  echo "==> No .env: creating one from .env.example with random secrets"
  cp .env.example .env
  for k in DB_PASSWORD JWT_SECRET WORKER_API_KEY IP_HASH_SALT REDIS_PASSWORD APP_ADMIN_PASSWORD; do
    sed -i.bak "s|^${k}=.*|${k}=$(openssl rand -hex 32)|" .env
  done
  sed -i.bak "s|^APP_ADMIN_EMAIL=.*|APP_ADMIN_EMAIL=admin@shadowtools.local|" .env; rm -f .env.bak
  echo "==> Admin login: admin@shadowtools.local / APP_ADMIN_PASSWORD in .env"
fi
if docker compose version >/dev/null 2>&1; then DC="docker compose"; else DC="docker-compose"; fi
echo "==> Building and starting (first build takes a few minutes)"
$DC up -d --build
$DC ps
echo "==> Frontend: http://localhost:3000   API: http://localhost:8081"
