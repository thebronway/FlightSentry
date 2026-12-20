# FlightSentry Maintenance Runbook

*Last updated: 2026-12-19*

All commands run inside Docker (`node:20-alpine`) to match the production container runtime. Do not run local `npm` commands on the host.

## Day-to-Day Testing & Local Builds

- Verify lockfile parity, TypeScript, OpenAPI spec, and Vitest:
  ```sh
  ./scripts/test.sh
  ```
- Run tests, rebuild the Docker image (`npm ci`), and restart the **production** container:
  ```sh
  ./scripts/build.sh
  ```
- Verify container health:
  ```sh
  curl -s http://127.0.0.1:4000/api/health
  ```

## Development Instance

The development instance runs beside production on port `4010`, with its own database, encryption key, and logins in `data-dev/` (`docker-compose.dev.yml`). It starts without a password, so keep it on a private network.

- Run tests, rebuild, and restart development only:
  ```sh
  ./scripts/build-dev.sh
  ```
- Stop it (its data is kept):
  ```sh
  docker compose -f docker-compose.dev.yml down
  ```
- Generate a restore file of made-up flights, with dates relative to today:
  ```sh
  ./scripts/generate-test-data.sh
  ```
  Restore the file from `data-dev/test-data/` in **Settings → Backup & Data**. **Restoring replaces every flight in the instance, so never restore this file in production.** It pauses price checks and turns off data sources, notifications, and email scanning. To add a test case, edit `scripts/test-data/scenarios.ts`.

## How to Update Packages

`package.json` is your list of allowed version ranges; `package-lock.json` is the exact tested tree used by `npm ci` in Docker and GitHub Actions.

1. **Check for outdated packages and security advisories (read-only):**
   ```sh
   docker run --rm -v "$(pwd):/app" -w /app node:20-alpine npm outdated
   docker run --rm -v "$(pwd):/app" -w /app node:20-alpine npm audit
   ```
2. **Edit `package.json`:**
   Update the target version(s). Group small patch/minor updates together, but do major version upgrades one at a time after checking release notes.
3. **Sync `package-lock.json` via Docker:**
   ```sh
   ./scripts/sync-lockfile.sh
   ```
4. **Test, rebuild, and commit:**
   ```sh
   ./scripts/build.sh
   ```
   Smoke-test the running app in your browser, then commit `package.json` and `package-lock.json` together.

> Avoid `npm audit fix --force`, which can jump major versions and introduce breaking changes.

## Periodic Maintenance

- **Base Image:** Periodically run `docker pull node:20-alpine` and `./scripts/build.sh` to pick up OS and OpenSSL security patches.
- **OpenFareScraper Compatibility & OpenAPI Contract Sync:** Update `OPENFARESCRAPER_MIN_VERSION` and `OPENFARESCRAPER_RECOMMENDED_VERSION` in `src/utils/openFareScraperVersion.ts` when `OpenFareScraper` ships API changes. Sync the committed OpenAPI 3.1 contract fixture (`tests/fixtures/openfarescraper-openapi.json`) on demand via:
  ```sh
  ./scripts/sync-openfarescraper-openapi.sh
  ```
  Or sync and run the full test suite in one step:
  ```sh
  SYNC_OPENFARESCRAPER_SPEC=1 ./scripts/test.sh
  ```
- **Database Backups:** Export a portable JSON backup or SQLite `.db` snapshot from **Settings → Backup & Data** before major upgrades.

## Release Checklist

1. Update `version` in `package.json`, `README.md`, `ROADMAP.md`, and add release notes to `CHANGELOG.md`.
2. Sync `package-lock.json` (`./scripts/sync-lockfile.sh`).
3. Run `./scripts/build.sh` (verifies `npm ci`, TypeScript, `docs/openapi.json` parity, Vitest, and the Docker image).
4. Commit all changes, tag the release (`git tag vX.Y.Z`), and push (`git push && git push origin vX.Y.Z`).