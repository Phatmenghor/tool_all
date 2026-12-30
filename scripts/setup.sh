#!/usr/bin/env bash
# One script to move the whole project (code in Docker + all data) to another computer.
#
#   OLD computer:  bash scripts/setup.sh export            -> data/migration/tool_all_data.tar.gz
#   NEW computer:  copy that file into <repo>/data/migration/, then
#                  bash scripts/setup.sh                   (same as: install)
#                  bash scripts/setup.sh install [bundle.tar.gz] [--all] [--keep-data]
#   Anytime:       bash scripts/setup.sh status | down | help
#
# install: checks Docker, builds .env (random secrets the first time), creates the volumes, starts
# PostgreSQL / Redis / Resource Storage, restores the bundle (databases + uploaded files) when one
# is given, creates the ShadowTools image key, then builds and starts backend, frontend and free-api.
# Restoring REPLACES the databases and uploaded files without asking; what was there is first saved
# in ~/tool_all_backups (the newest 3 are kept). On a computer that already has databases a bundle is
# restored only when you name it on the command line.
# If an image cannot be built, the others still start; a failed frontend runs on this computer with npm.
# --all also starts the movie site. The bundle holds passwords and all data: never commit it.
# Works with bash 3.2 (macOS) and Git Bash on Windows.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
export MSYS_NO_PATHCONV=1 # Git Bash on Windows: do not rewrite /data style paths given to docker

DATABASES="shadowtools movie shadowtools_free"
PG_VOLUME=tool_all_shadowtools-pg
STORAGE_VOLUME=tool_all_movie-storage
HELPER_IMAGE=postgres:16-alpine # already needed by the stack, has sh + tar
PG=(docker compose -f services/postgres.yml --env-file .env)

TMPDIRS=""
NEW_TMP=""
cleanup() { local d; for d in $TMPDIRS; do rm -rf "$d"; done; }
trap cleanup EXIT
# hostpath <dir>: the path form Docker accepts for -v (Windows needs C:/..., not /tmp/...)
hostpath() { if (cd "$1" && pwd -W) 2>/dev/null; then :; else (cd "$1" && pwd); fi; }
new_tmp() { NEW_TMP=$(mktemp -d); TMPDIRS="$TMPDIRS $NEW_TMP"; }

say() { printf '\n==> %s\n' "$*"; }
note() { printf '    %s\n' "$*"; }
die() { printf '\n!! %s\n' "$*" >&2; exit 1; }

# ---------------------------------------------------------------------------------- .env helpers
ENV_FILE=${ENV_FILE:-.env} # tests point this at a scratch copy
envget() { [ -f "$ENV_FILE" ] && grep -m1 "^$1=" "$ENV_FILE" | cut -d= -f2- || true; }
envset() { # envset KEY VALUE  (replaces the line or appends it; values are never echoed)
  local tmp
  tmp=$(mktemp)
  K="$1" V="$2" awk 'BEGIN{FS=OFS="="; k=ENVIRON["K"]; v=ENVIRON["V"]; d=0}
    $1==k && !d {print k "=" v; d=1; next} {print} END{if(!d) print k "=" v}' "$ENV_FILE" >"$tmp"
  cat "$tmp" >"$ENV_FILE"
  rm -f "$tmp"
}
dbuser() { local u; u=$(envget DB_USERNAME); echo "${u:-postgres}"; }
secret() { openssl rand -hex "${1:-24}"; }
is_placeholder() { [ -z "$1" ] || [ "$1" = "change-me" ]; }

# ------------------------------------------------------------------------------------- checks
preflight() {
  command -v docker >/dev/null || die "Docker is not installed. Install Docker Desktop, start it, then run this again."
  docker info >/dev/null 2>&1 || die "Docker is installed but not running. Start Docker Desktop, wait until it is running, then run this again."
  docker compose version >/dev/null 2>&1 || die "Docker Compose v2 is missing. Update Docker Desktop."
  local c
  for c in curl tar openssl awk; do command -v "$c" >/dev/null || die "'$c' is required but not installed."; done
  command -v python3 >/dev/null || command -v node >/dev/null || die "python3 or node is required (to read JSON). Install one of them."
  local mem
  mem=$(docker info --format '{{.MemTotal}}' 2>/dev/null || echo 0)
  if [ "${mem:-0}" -gt 0 ] && [ "$mem" -lt 6000000000 ]; then
    note "Warning: Docker has under 6 GB of memory. The Java builds may fail: raise it in Docker Desktop > Settings > Resources."
  fi
}

ensure_env() {
  if [ ! -f "$ENV_FILE" ]; then
    # new random passwords would not open databases that already exist on this computer: stop instead of guessing
    if [ "$ENV_FILE" = .env ] && docker volume inspect "$PG_VOLUME" >/dev/null 2>&1; then
      die "This computer already has databases but no .env. Put your .env back (copy .env.example and fill in the same passwords), then run this again."
    fi
    say "Creating .env from .env.example with new random secrets"
    cp .env.example "$ENV_FILE"
  fi
  local k
  for k in DB_PASSWORD IP_HASH_SALT REDIS_PASSWORD APP_ADMIN_PASSWORD STORAGE_ADMIN_PASSWORD MEDIA_KEY SHADOWTOOLS_MEDIA_KEY; do
    if is_placeholder "$(envget "$k")"; then envset "$k" "$(secret)"; note "generated $k"; fi
  done
  if is_placeholder "$(envget JWT_SECRET)"; then envset JWT_SECRET "$(secret 32)"; note "generated JWT_SECRET"; fi
  if [ -z "$(envget APP_ADMIN_EMAIL)" ]; then envset APP_ADMIN_EMAIL admin@shadowtools.local; fi
  if [ -z "$(envget STORAGE_ADMIN_USERNAME)" ]; then envset STORAGE_ADMIN_USERNAME admin; fi
}

# ---------------------------------------------------------------------------------- JSON helper
# project_key <code>: reads the storage "list projects" or "create project" JSON on stdin and prints that project's key.
project_key() {
  if command -v node >/dev/null; then
    node -e '
let s = ""; process.stdin.on("data", c => s += c).on("end", () => {
  try {
    let d = JSON.parse(s); d = d.data || d; let rows = d.content || d; if (!Array.isArray(rows)) rows = [rows];
    const r = rows.find(x => x && x.code === process.argv[1] && x.projectKey); if (r) console.log(r.projectKey);
  } catch (e) {}
});' "$1"
  else
    python3 -c '
import sys, json
code = sys.argv[1]
try:
    d = json.load(sys.stdin)
except Exception:
    sys.exit(0)
d = d.get("data", d) if isinstance(d, dict) else d
rows = d.get("content", d) if isinstance(d, dict) and "content" in d else d
rows = [rows] if isinstance(rows, dict) else (rows or [])
for r in rows:
    if r.get("code") == code and r.get("projectKey"):
        print(r["projectKey"]); break
' "$1" | tr -d '\r'
  fi
}

storage_api() { # storage_api <curl args...>: admin login is passed through a config, not the command line
  # Piped, not <(...): the native curl that Git Bash uses on Windows cannot open a /dev/fd path.
  printf 'user = "%s:%s"\n' "$(envget STORAGE_ADMIN_USERNAME)" "$(envget STORAGE_ADMIN_PASSWORD)" | curl -s --config - "$@"
}

# ------------------------------------------------------------------------------------ services
start_shared_services() {
  say "Starting PostgreSQL and Redis"
  docker volume create "$PG_VOLUME" >/dev/null
  docker volume create "$STORAGE_VOLUME" >/dev/null
  bash scripts/services/postgres.sh start
  bash scripts/services/redis.sh start
  bash scripts/db/create-databases.sh
}

wait_storage() {
  local base=$1 i
  for i in $(seq 1 45); do
    if [ "$(storage_api -o /dev/null -w '%{http_code}' "$base/api/v1/admin/media/projects" || true)" = 200 ]; then return 0; fi
    sleep 2
  done
  die "Resource Storage did not answer on $base. Check: docker logs shadow-services-resource-storage-1"
}

sync_media_key() { # the image key the ShadowTools backend sends; lives inside the storage database
  say "Checking the ShadowTools image key"
  local base key resp port
  port=$(envget STORAGE_PORT)
  base="http://localhost:${port:-8390}"
  wait_storage "$base"
  key=$(storage_api "$base/api/v1/admin/media/projects" | project_key shadowtools || true)
  if [ -z "$key" ]; then
    note "no 'shadowtools' project in storage yet: creating it"
    resp=$(storage_api -H 'Content-Type: application/json' -d '{"code":"shadowtools","name":"ShadowTools"}' "$base/api/v1/admin/media/projects")
    key=$(printf '%s' "$resp" | project_key shadowtools || true)
  fi
  [ -n "$key" ] || die "Could not get the ShadowTools image key from storage. Check the STORAGE_ADMIN_* values in .env."
  if [ "$key" != "$(envget SHADOWTOOLS_MEDIA_KEY)" ]; then envset SHADOWTOOLS_MEDIA_KEY "$key"; note "SHADOWTOOLS_MEDIA_KEY in .env updated"; else note "already correct"; fi
}

app_compose() { # app_compose <all:0|1> <compose args...>
  local all=$1
  shift
  if [ "$all" = 1 ]; then docker compose --env-file .env --profile free-api --profile movie "$@"; else docker compose --env-file .env --profile free-api "$@"; fi
}

# On a network that inspects HTTPS, scripts/export-extra-ca.ps1 (Windows) saves this file once.
use_extra_ca() {
  local f="$HOME/.tool_all_extra_ca.pem"
  [ -z "${EXTRA_CA_FILE:-}" ] && [ -s "$f" ] || return 0
  if command -v cygpath >/dev/null; then f=$(cygpath -m "$f"); fi
  export EXTRA_CA_FILE="$f"
  note "building the frontend with the extra root certificate from $f"
}

FAILED_BUILDS=""
build_and_start_apps() {
  local all=$1 svc services="backend frontend free-api" built=""
  use_extra_ca
  [ "$all" = 1 ] && services="$services movie-backend movie-frontend"
  say "Building images one at a time (first build takes several minutes, needs internet)"
  FAILED_BUILDS=""
  for svc in $services; do
    note "building $svc"
    if app_compose "$all" build "$svc"; then built="$built $svc"; else
      FAILED_BUILDS="$FAILED_BUILDS $svc"
      note "$svc did not build: continuing with the others"
    fi
  done
  [ -n "$built" ] || return 0
  say "Starting the apps"
  # shellcheck disable=SC2086
  app_compose "$all" up -d --wait $built || note "some apps did not become healthy: see docker compose logs"
}

# Runs after the status table. A frontend that could not be built in Docker runs here with npm instead.
finish() {
  [ -n "$FAILED_BUILDS" ] || { say "Done: everything was built and started"; return 0; }
  say "Not built:$FAILED_BUILDS"
  case " $FAILED_BUILDS " in
    *" backend "*) die "The website needs the backend. Fix its build error above, then run this again." ;;
    *" frontend "*) ;;
    *) die "The other apps are running. Fix the build errors above, then run this again." ;;
  esac
  command -v npm >/dev/null || die "npm is not installed, so the frontend cannot run outside Docker."
  app_compose 1 stop frontend >/dev/null 2>&1 || true # an older container would hold port 3000
  cd learning-mode/frontend
  [ -d node_modules/next ] || npm ci --no-audit --no-fund
  say "Starting the frontend on this computer: http://localhost:3000  (keep this window open; Ctrl+C stops it)"
  npm run dev -- -p 3000
}

# ---------------------------------------------------------------------------------------- data
db_exists() { "${PG[@]}" exec -T postgres psql -U "$(dbuser)" -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$1'" | grep -q 1; }

export_bundle() {
  preflight
  [ -f .env ] || die "No .env here, so there is nothing to export. Run this on the computer that has the data."
  docker volume inspect "$PG_VOLUME" >/dev/null 2>&1 || die "No data volume ($PG_VOLUME) on this computer: nothing to export."
  say "Making sure PostgreSQL is running"
  bash scripts/services/postgres.sh start >/dev/null
  local stage out db DB_USER
  new_tmp; stage=$NEW_TMP
  DB_USER=$(dbuser)
  for db in $DATABASES; do
    if db_exists "$db"; then
      say "Dumping database $db"
      "${PG[@]}" exec -T postgres pg_dump -U "$DB_USER" --no-owner --no-privileges "$db" >"$stage/db_$db.sql"
      note "$(wc -c <"$stage/db_$db.sql" | tr -d ' ') bytes"
    else
      note "database $db does not exist here: skipped"
    fi
  done
  if docker volume inspect "$STORAGE_VOLUME" >/dev/null 2>&1; then
    say "Packing uploaded files (images and media)"
    docker run --rm -v "$STORAGE_VOLUME":/data:ro -v "$(hostpath "$stage")":/out --entrypoint tar "$HELPER_IMAGE" czf /out/storage.tar.gz -C /data .
    note "$(wc -c <"$stage/storage.tar.gz" | tr -d ' ') bytes"
  fi
  cp .env "$stage/env"
  {
    echo "created: $(date '+%Y-%m-%d %H:%M:%S %z')"
    echo "git: $(git rev-parse --short HEAD 2>/dev/null || echo unknown) on $(git branch --show-current 2>/dev/null || echo unknown)"
    echo "flyway: $("${PG[@]}" exec -T postgres psql -U "$DB_USER" -d shadowtools -tAc 'select max(version::int) from flyway_schema_history' 2>/dev/null | tr -d ' \r' || echo unknown)"
  } >"$stage/manifest.txt"
  mkdir -p data/migration
  out="data/migration/tool_all_data.tar.gz" # one fixed name: an export replaces the old bundle, never adds a second one
  tar czf "$out.tmp" -C "$stage" . && mv -f "$out.tmp" "$out"
  chmod 600 "$out"
  # remove bundles from older versions of this script (timestamped names)
  for old in data/migration/tool_all_data_2*.tar.gz; do [ -f "$old" ] && rm -f "$old"; done
  say "Bundle ready: $out ($(wc -c <"$out" | tr -d ' ') bytes)"
  note "It holds your .env passwords and all data: never commit it. Copy it to the other computer yourself."
  note "On the new computer: clone, copy the bundle into data/migration/, then run  bash scripts/setup.sh"
}

# Saves the current databases and uploads before a restore replaces them. Any failure stops the script.
backup_current() {
  local root="${BACKUP_DIR:-$HOME/tool_all_backups}" out db user
  out="$root/$(date '+%Y%m%d-%H%M%S')"
  say "Saving the current data to $out"
  mkdir -p "$out"
  chmod 700 "$root" "$out"
  user=$(dbuser)
  for db in $DATABASES; do
    if db_exists "$db"; then "${PG[@]}" exec -T postgres pg_dump -U "$user" --no-owner --no-privileges "$db" >"$out/db_$db.sql" || die "Could not save $db, so nothing was replaced."; fi
  done
  if docker volume inspect "$STORAGE_VOLUME" >/dev/null 2>&1; then
    docker run --rm -v "$STORAGE_VOLUME":/data:ro -v "$(hostpath "$out")":/out --entrypoint tar "$HELPER_IMAGE" czf /out/storage.tar.gz -C /data . ||
      die "Could not save the uploaded files, so nothing was replaced."
  fi
  # keep the newest 3 (the names are timestamps, so they sort by age)
  ls -1d "$root"/2*-* | sort -r | tail -n +4 | while IFS= read -r db; do rm -rf "$db"; done
}

restore_bundle() { # restore_bundle <bundle> <fresh_pg:0|1>
  local bundle=$1 fresh=$2 dir db
  [ -f "$bundle" ] || die "Bundle not found: $bundle"
  new_tmp; dir=$NEW_TMP
  # a bundle made on a Mac carries file tags that GNU tar only warns about
  local quiet=""
  if tar --version 2>/dev/null | grep -q GNU; then quiet="--warning=no-unknown-keyword"; fi
  # shellcheck disable=SC2086
  tar $quiet -xzf "$bundle" -C "$dir" || die "Could not read the bundle (is it complete?)."
  note "bundle: $(tr '\n' ' ' <"$dir/manifest.txt" 2>/dev/null)"
  # nothing may use the databases or the file volume while they are replaced
  app_compose 1 down >/dev/null 2>&1 || true
  bash scripts/services/resource-storage.sh stop >/dev/null 2>&1 || true
  if [ "$fresh" != 1 ]; then backup_current; fi
  local user
  user=$(dbuser)
  for db in $DATABASES; do
    [ -f "$dir/db_$db.sql" ] || continue
    say "Restoring database $db"
    "${PG[@]}" exec -T postgres psql -q -U "$user" -d postgres -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS $db WITH (FORCE)" -c "CREATE DATABASE $db" >/dev/null
    "${PG[@]}" exec -T postgres psql -q -U "$user" -d "$db" -v ON_ERROR_STOP=1 <"$dir/db_$db.sql" >/dev/null
  done
  if [ -f "$dir/storage.tar.gz" ]; then
    say "Restoring uploaded files"
    docker run --rm -v "$STORAGE_VOLUME":/data -v "$(hostpath "$dir")":/in:ro --entrypoint sh "$HELPER_IMAGE" \
      -c 'find /data -mindepth 1 -delete; tar xzf /in/storage.tar.gz -C /data'
  fi
}

# --------------------------------------------------------------------------------------- install
install() {
  local bundle="" all=0 keep=0 arg fresh=0 explicit=1
  for arg in "$@"; do
    case "$arg" in
      --all) all=1 ;;
      --keep-data) keep=1 ;;
      --yes | -y) ;; # kept so older commands still work: restoring no longer asks
      -*) die "Unknown option $arg (see: bash scripts/setup.sh help)" ;;
      *) bundle=$arg ;;
    esac
  done
  if [ -z "$bundle" ]; then
    explicit=0
    bundle=$(ls -1t data/migration/*.tar.gz 2>/dev/null | head -1 || true)
    [ -n "$bundle" ] && note "using the newest bundle: $bundle"
  fi
  preflight
  docker volume inspect "$PG_VOLUME" >/dev/null 2>&1 || fresh=1
  # existing databases are only replaced when a bundle is named on the command line (and never with --keep-data)
  if [ "$fresh" != 1 ] && { [ "$keep" = 1 ] || [ "$explicit" = 0 ]; }; then bundle=""; fi

  # A brand new database takes its password from .env, so the bundle's .env can be used as it is.
  if [ -n "$bundle" ] && [ "$fresh" = 1 ]; then
    [ -f "$bundle" ] || die "Bundle not found: $bundle"
    local peek
    new_tmp; peek=$NEW_TMP
    tar xzf "$bundle" -C "$peek" env 2>/dev/null || true
    if [ -f "$peek/env" ]; then
      if [ -f .env ]; then cp .env .env.before-restore; fi
      cp "$peek/env" .env
      note ".env taken from the bundle (the previous one is kept as .env.before-restore)"
    fi
  fi
  ensure_env

  start_shared_services
  if [ -n "$bundle" ]; then restore_bundle "$bundle" "$fresh"; else note "no restore: keeping the data that is here (a new database starts empty)"; fi
  bash scripts/services/resource-storage.sh start
  sync_media_key
  build_and_start_apps "$all"
  show_status
  finish
}

show_status() {
  say "Status"
  docker ps --format 'table {{.Names}}\t{{.Status}}' | grep -E "NAMES|tool_all|shadow-services|movie" || true
  local tools site api
  tools=$("${PG[@]}" exec -T postgres psql -U "$(dbuser)" -d shadowtools -tAc "select count(*) from tool_definitions where is_deleted=false and active" 2>/dev/null | tr -d ' \r' || echo "?")
  site=$(curl -s -o /dev/null -w '%{http_code}' http://localhost:3000/ || echo "-")
  api=$(curl -s -o /dev/null -w '%{http_code}' http://localhost:8081/actuator/health || echo "-")
  echo
  echo "  Website     http://localhost:3000        (HTTP $site)"
  echo "  API         http://localhost:8081        (health HTTP $api)"
  echo "  Images      http://localhost:8390"
  echo "  Active tools in the database: $tools"
  echo "  Admin sign-in: $(envget APP_ADMIN_EMAIL) / the APP_ADMIN_PASSWORD value in .env"
}

stop_all() {
  say "Stopping every app and shared service (data is kept in the Docker volumes)"
  app_compose 1 down || true
  bash scripts/services/all.sh stop || true
}

usage() { sed -n '2,17p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; }

main() {
  case "${1:-install}" in
    install) shift || true; install "$@" ;;
    export) export_bundle ;;
    status) show_status ;;
    down | stop) stop_all ;;
    help | -h | --help) usage ;;
    *) install "$@" ;; # a bundle path or flag given directly
  esac
}

# Run only when executed, so tests can load the functions with `source`.
if [ "${BASH_SOURCE[0]}" = "$0" ]; then main "$@"; fi
