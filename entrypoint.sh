#!/bin/sh
set -e

if [ "$(id -u)" = "0" ]; then
  mkdir -p /data
  chown -R 10001:10001 /data 2>/dev/null || true
  exec setpriv --reuid=10001 --regid=10001 --clear-groups \
    uvicorn api.main:app --host 0.0.0.0 --port "${PORT:-8000}" --workers 1
fi

exec uvicorn api.main:app --host 0.0.0.0 --port "${PORT:-8000}" --workers 1