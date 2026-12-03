#!/bin/sh
set -eu

DATA_PATH="${DATA_DIR:-/app/data}"

# On initial boot as root, ensure the data volume is writable by the non-root node user, then drop privileges
if [ "$(id -u)" = "0" ]; then
  mkdir -p "$DATA_PATH"
  chown -R node:node "$DATA_PATH"
  exec su-exec node:node "$0" "$@"
fi

export PORT="${PORT:-4000}"
export HOSTNAME="${HOSTNAME:-0.0.0.0}"

SHUTTING_DOWN=0
WEB_PID=""
WORKER_PID=""
SLEEP_PID=""

shutdown() {
  if [ "$SHUTTING_DOWN" -eq 1 ]; then
    return
  fi
  SHUTTING_DOWN=1
  echo "[Entrypoint] Shutdown signal received. Stopping FlightSentry processes..."

  if [ -n "$SLEEP_PID" ] && kill -0 "$SLEEP_PID" 2>/dev/null; then
    kill -TERM "$SLEEP_PID" 2>/dev/null || true
  fi

  if [ -n "$WORKER_PID" ] && kill -0 "$WORKER_PID" 2>/dev/null; then
    kill -TERM "$WORKER_PID" 2>/dev/null || true
  fi

  if [ -n "$WEB_PID" ] && kill -0 "$WEB_PID" 2>/dev/null; then
    kill -TERM "$WEB_PID" 2>/dev/null || true
  fi

  if [ -n "$WORKER_PID" ]; then
    wait "$WORKER_PID" 2>/dev/null || true
  fi

  if [ -n "$WEB_PID" ]; then
    wait "$WEB_PID" 2>/dev/null || true
  fi

  echo "[Entrypoint] All processes stopped cleanly."
  exit 0
}

trap shutdown TERM INT

echo "[Entrypoint] Starting FlightSentry web server on ${HOSTNAME}:${PORT} (uid=$(id -u))..."
node /app/server.js &
WEB_PID=$!

echo "[Entrypoint] Starting FlightSentry background worker..."
node /app/dist/worker.cjs &
WORKER_PID=$!

while [ "$SHUTTING_DOWN" -eq 0 ]; do
  if ! kill -0 "$WEB_PID" 2>/dev/null; then
    wait "$WEB_PID" || WEB_EXIT=$?
    WEB_EXIT="${WEB_EXIT:-0}"
    if [ "$SHUTTING_DOWN" -eq 0 ]; then
      echo "[Entrypoint] Web server exited unexpectedly (code ${WEB_EXIT}). Stopping worker..."
      SHUTTING_DOWN=1
      if [ -n "$WORKER_PID" ] && kill -0 "$WORKER_PID" 2>/dev/null; then
        kill -TERM "$WORKER_PID" 2>/dev/null || true
        wait "$WORKER_PID" 2>/dev/null || true
      fi
      exit "$WEB_EXIT"
    fi
    break
  fi

  if ! kill -0 "$WORKER_PID" 2>/dev/null; then
    wait "$WORKER_PID" || WORKER_EXIT=$?
    WORKER_EXIT="${WORKER_EXIT:-0}"
    if [ "$SHUTTING_DOWN" -eq 0 ]; then
      echo "[Entrypoint] Background worker exited unexpectedly (code ${WORKER_EXIT}). Restarting in 5s..."
      sleep 5 &
      SLEEP_PID=$!
      wait "$SLEEP_PID" 2>/dev/null || true
      SLEEP_PID=""
      if [ "$SHUTTING_DOWN" -eq 0 ]; then
        node /app/dist/worker.cjs &
        WORKER_PID=$!
      fi
    fi
  fi

  sleep 1 &
  SLEEP_PID=$!
  wait "$SLEEP_PID" 2>/dev/null || true
  SLEEP_PID=""
done