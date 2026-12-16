#!/bin/sh
set -e

# Optionally sync the committed OpenFareScraper OpenAPI fixture before running contract tests
if [ "${SYNC_OPENFARESCRAPER_SPEC:-0}" = "1" ]; then
  ./scripts/sync-openfarescraper-openapi.sh
fi

# Verify strict lockfile parity, run TypeScript typecheck, auto-export docs/openapi.json (via pretest), and run Vitest in Docker
docker run --rm -v "$(pwd):/app" -w /app node:20-alpine sh -c "npm ci --dry-run > /dev/null && npx tsc --noEmit --incremental false && npm test"