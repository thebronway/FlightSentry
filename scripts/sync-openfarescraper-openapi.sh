#!/bin/sh
set -e

SPEC_URL="${OPENFARESCRAPER_OPENAPI_URL:-https://raw.githubusercontent.com/thebronway/OpenFareScraper/main/docs/openapi.json}"
TARGET_FILE="tests/fixtures/openfarescraper-openapi.json"

docker run --rm -v "$(pwd):/app" -w /app -e SPEC_URL="$SPEC_URL" -e TARGET_FILE="$TARGET_FILE" node:20-alpine node -e '
const fs = require("fs");
const path = require("path");

(async () => {
  const url = process.env.SPEC_URL;
  const target = path.resolve(process.cwd(), process.env.TARGET_FILE);
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) {
    throw new Error(`Failed to fetch OpenFareScraper OpenAPI spec (HTTP ${res.status}): ${url}`);
  }
  const spec = await res.json();
  if (!spec || typeof spec !== "object" || typeof spec.openapi !== "string" || !spec.paths) {
    throw new Error("Fetched payload is not a valid OpenAPI document.");
  }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, `${JSON.stringify(spec, null, 2)}\n`, "utf8");
  console.log(`[sync-openfarescraper-openapi] Updated ${process.env.TARGET_FILE} to OpenFareScraper v${spec.info?.version || "unknown"} (OpenAPI ${spec.openapi})`);
})().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
'