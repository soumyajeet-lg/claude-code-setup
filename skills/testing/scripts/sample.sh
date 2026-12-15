#!/usr/bin/env bash
# Sample CPU, memory and (optionally) DB connections of one process until it exits
# or this script is killed.
#
# Usage:
#   bash sample.sh <app-pid> <out.csv> [postgres-container]
#
# Environment
#   INTERVAL        Seconds between samples (default 1)
#   DB_SAMPLE_CMD   Optional command printing the current DB connection count as one
#                   integer. Run with `bash -c`, so only set it yourself. Takes
#                   precedence over the container argument.
#   CONTAINER_RUNTIME  docker | podman, used with [postgres-container]
#                   (default: docker if installed, otherwise podman)
#   PGUSER          Database user for the container query (default postgres)
#
# With [postgres-container], DB connections are counted by running
#   psql -Atc "select count(*) from pg_stat_activity where backend_type='client backend'"
# inside that local container once per sample.
#
# Output CSV columns: epoch,cpu_pct,rss_mb,db_connections
#   cpu_pct is CPU use of this one process between two samples (100 = one full core).
#   On Linux it comes from /proc deltas. Elsewhere it falls back to `ps`, which reports
#   the average since process start and under-reads short bursts. Child processes
#   (workers, clusters) are NOT included: pass their PIDs in separate runs.
set -euo pipefail

if [ "$#" -lt 2 ] || [ "$#" -gt 3 ]; then
  sed -n '2,/^set -euo/p' "$0" | sed '$d' | sed 's/^# \{0,1\}//' >&2
  exit 2
fi
PID=$1
OUT=$2
PG=${3:-}
INTERVAL=${INTERVAL:-1}
DB_CMD=${DB_SAMPLE_CMD:-}
if [ -z "$DB_CMD" ] && [ -n "$PG" ]; then
  RT=${CONTAINER_RUNTIME:-}
  if [ -z "$RT" ]; then
    if command -v docker >/dev/null 2>&1; then RT=docker; else RT=podman; fi
  fi
  command -v "$RT" >/dev/null 2>&1 || { echo "container runtime '$RT' not found" >&2; exit 2; }
fi

echo "epoch,cpu_pct,rss_mb,db_connections" >"$OUT"

use_proc=0
if [ -r "/proc/$PID/stat" ]; then
  use_proc=1
  TICKS=$(getconf CLK_TCK)
fi

# CPU ticks (user + system) of the process, from /proc. Field 2 (the command name) may
# contain spaces, so cut everything up to the last ")" first.
cpu_ticks() {
  local stat rest
  stat=$(<"/proc/$PID/stat") || return 1
  rest=${stat##*) }
  read -r -a f <<<"$rest"
  echo $(( f[11] + f[12] ))
}

prev_ticks=""
prev_t=""
if [ "$use_proc" = 1 ]; then prev_ticks=$(cpu_ticks) || exit 0; prev_t=$(date +%s.%N); fi

while kill -0 "$PID" 2>/dev/null; do
  sleep "$INTERVAL"
  kill -0 "$PID" 2>/dev/null || break
  now=$(date +%s.%N)

  if [ "$use_proc" = 1 ]; then
    ticks=$(cpu_ticks) || break
    cpu=$(awk -v d=$((ticks - prev_ticks)) -v hz="$TICKS" -v t0="$prev_t" -v t1="$now" \
      'BEGIN { dt = t1 - t0; v = (dt > 0) ? (d / hz) / dt * 100 : 0; printf "%.1f", v }')
    prev_ticks=$ticks
    prev_t=$now
    rss_kb=$(awk '/^VmRSS:/ {print $2}' "/proc/$PID/status" 2>/dev/null || echo 0)
  else
    read -r cpu rss_kb < <(ps -o %cpu=,rss= -p "$PID") || break
  fi

  conns=""
  if [ -n "$DB_CMD" ]; then
    conns=$(bash -c "$DB_CMD" 2>/dev/null | tr -d '[:space:]' || true)
  elif [ -n "$PG" ]; then
    conns=$("$RT" exec "$PG" psql -U "${PGUSER:-postgres}" -Atc \
      "select count(*) from pg_stat_activity where backend_type='client backend'" 2>/dev/null | tr -d '[:space:]' || true)
  fi
  echo "$(date +%s),${cpu:-0},$(( ${rss_kb:-0} / 1024 )),${conns}" >>"$OUT"
done
