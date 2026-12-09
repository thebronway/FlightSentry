#!/bin/sh
set -e

# Verify strict lockfile parity, run TypeScript typecheck, auto-export docs/openapi.json (via pretest), and run Vitest in Docker
docker run --rm -v "$(pwd):/app" -w /app node:20-alpine sh -c "npm ci --dry-run > /dev/null && npx tsc --noEmit --incremental false && npm test"