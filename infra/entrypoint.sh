#!/bin/sh
set -eu

if [ "${RUN_MIGRATIONS:-true}" = true ]; then
  (cd /app/apps/api && node /app/node_modules/prisma/build/index.js migrate deploy)
fi

exec node /app/apps/api/dist/index.js
