#!/bin/sh
set -e

# Run TypeScript typecheck, auto-export docs/openapi.json (via pretest), and run Vitest in Docker
docker run --rm -v "$(pwd):/app" -w /app node:20-alpine sh -c "npx tsc --noEmit --incremental false && npm test"