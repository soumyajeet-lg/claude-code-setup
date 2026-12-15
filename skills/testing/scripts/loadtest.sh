#!/usr/bin/env bash
# One k6 run + resource sampling + one summary row.
#
# Usage:
#   BASE=http://127.0.0.1:3000 URL_PATH=/api/items PROFILE=load RATE=200 \
#     bash loadtest.sh <label> <app-pid> <out-dir> [postgres-container]
#
# Arguments
#   label     Short name for this run, e.g. "baseline" or "with-index"
#   app-pid   PID of the process under test (sampled for CPU and memory).
#             Find it from a port:  ss -ltnpH 'sport = :3000'
#   out-dir   Directory for raw results (created if missing)
#   postgres-container  Optional. Name of a local Postgres container; DB connections
#             are sampled from it (see sample.sh; CONTAINER_RUNTIME=docker|podman).
#
# Environment
#   All endpoint settings are documented in k6-endpoint.js
#   (BASE, URL_PATH, METHOD, BODY, HEADERS, PROFILE, RATE, P95_MS, ...).
#   DB_SAMPLE_CMD  Optional command that prints the current number of DB
#                  connections as a single integer, sampled every second.
#                  Example: DB_SAMPLE_CMD='psql "$LOCAL_DB_URL" -Atc "select count(*) from pg_stat_activity"'
#   ALLOW_REMOTE=1 Permit a non-local BASE. Dedicated performance environment
#                  only. Never production, never a shared staging system.
#
# Exit codes
#   0   run finished, all k6 thresholds passed
#   99  run finished, at least one k6 threshold failed (a real result, not an error)
#   2   bad usage or unsafe target (nothing was sent)
#   other  k6 or tooling error; do not trust the numbers
set -euo pipefail

if [ "$#" -lt 3 ]; then
  sed -n '2,/^set -euo/p' "$0" | sed '$d' | sed 's/^# \{0,1\}//' >&2
  exit 2
fi
LABEL=$1
PID=$2
OUT=$3
PG=${4:-}
HERE=$(cd "$(dirname "$0")" && pwd)

command -v k6 >/dev/null || { echo "k6 not found. Install it (needs approval) or see references/load-testing.md" >&2; exit 2; }
command -v node >/dev/null || { echo "node not found (needed for summarize.js)" >&2; exit 2; }
kill -0 "$PID" 2>/dev/null || { echo "no running process with pid $PID" >&2; exit 2; }

# ---- Safety: only local targets unless explicitly allowed -------------------
BASE=${BASE:?BASE required}
case "$BASE" in
  http://*|https://*) ;;
  *) echo "refusing: BASE must start with http:// or https://, got $BASE" >&2; exit 2 ;;
esac
case "$BASE" in
  *@*) echo "refusing: BASE must not contain credentials (user@host)" >&2; exit 2 ;;
esac
HOSTPORT=${BASE#*://}
HOSTPORT=${HOSTPORT%%/*}
case "$HOSTPORT" in
  \[*\]*) HOST=${HOSTPORT%%]*}] ;;    # [::1]:3000
  *)      HOST=${HOSTPORT%%:*} ;;     # localhost:3000
esac
case "$HOST" in
  localhost|127.0.0.1|"[::1]") ;;
  *)
    if [ "${ALLOW_REMOTE:-}" != "1" ]; then
      echo "refusing: BASE host '$HOST' is not local. Set ALLOW_REMOTE=1 only for a dedicated perf environment." >&2
      exit 2
    fi
    echo "WARNING: running against non-local host '$HOST' (ALLOW_REMOTE=1). Confirm it is a dedicated perf environment." >&2
    ;;
esac
export BASE

mkdir -p "$OUT"
SLUG=$(printf '%s' "$LABEL" | tr -c 'A-Za-z0-9' '-')

# ---- Resource sampler runs for the duration of the k6 run -------------------
bash "$HERE/sample.sh" "$PID" "$OUT/$SLUG.samples.csv" ${PG:+"$PG"} &
SAMPLER=$!
cleanup() { kill "$SAMPLER" 2>/dev/null || true; wait "$SAMPLER" 2>/dev/null || true; }
trap cleanup EXIT

K6_RC=0
k6 run --quiet --summary-export "$OUT/$SLUG.summary.json" --out "csv=$OUT/$SLUG.csv" \
  "$HERE/k6-endpoint.js" >"$OUT/$SLUG.k6.log" 2>&1 || K6_RC=$?
cleanup

# 0 = pass, 99 = thresholds failed (still a valid result). Anything else = no usable result.
if [ "$K6_RC" -ne 0 ] && [ "$K6_RC" -ne 99 ]; then
  echo "k6 failed with exit code $K6_RC. Last log lines:" >&2
  tail -n 15 "$OUT/$SLUG.k6.log" >&2
  exit "$K6_RC"
fi

node "$HERE/summarize.js" "$LABEL" "$OUT/$SLUG.summary.json" "$OUT/$SLUG.csv" \
  "$OUT/$SLUG.samples.csv" "${P95_MS:-300}"
exit "$K6_RC"
