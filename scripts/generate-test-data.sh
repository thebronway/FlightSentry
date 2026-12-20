#!/bin/sh
set -e

# Use the same timezone as the instance, so "today" is the right day
TZ_NAME=""
if [ -f .env ]; then
  TZ_NAME="$(grep -E '^[[:space:]]*TZ=' .env | tail -n 1 | cut -d'=' -f2- | tr -d '[:space:]"'\''')"
fi

# Write a restore file of made-up flights to data-dev/test-data/ for the development instance
docker run --rm -v "$(pwd):/app" -w /app -e TZ="${TZ_NAME:-UTC}" node:20-alpine npx tsx scripts/generate-test-data.ts
