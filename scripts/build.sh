#!/bin/sh
set -e

# 1. Sync package-lock.json, auto-export docs/openapi.json (via pretest), and run Vitest
docker run --rm -v "$(pwd):/app" -w /app node:20-alpine sh -c "npm install --package-lock-only && npm test"

# 2. Build the production image and restart FlightSentry
docker compose up -d --build