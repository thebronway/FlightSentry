# FlightSentry Roadmap

*Last updated: 2026-12-01*  
*Current Version: v1.0.6*

## Overview
This document tracks planned security hardening, stability fixes, component deduplication, architectural refactoring, database cleanup, and production release milestones for FlightSentry.

## Release Roadmap

### Release v1.0.7: Dashboard, Flight Cards, Mobile Condensed Fallback, Modals & History/Chart Polish
*Scope: `src/components/dashboard/DashboardClient.tsx`, `src/components/FlightCard.tsx`, `src/components/FlightCardCondensed.tsx`, `src/components/flightCardCondensed/*`, `src/components/flightCardShared/*`, `src/components/QuotaRibbon.tsx`, `src/components/quotaRibbon/*`, `src/components/FlightModal.tsx`, `src/components/flightModal/**`, `src/components/ConvertFlightModal.tsx`, `src/components/HistoryModal.tsx`, `src/components/history/**`, `src/components/PriceChart.tsx`, `src/components/priceChart/**`, `src/components/common/**`, `src/hooks/*`, `src/utils/format.ts`, `src/utils/date.ts`, `package.json`*

- **Mobile & Tablet Condensed View Fixes (`< 1287px` Fallback)**
  - *Problem:* `CondensedMobileCard.tsx` duplicates `FlightCard.tsx` with a cramped mobile layout when `viewMode === 'condensed'` is active below the `1287px` desktop table breakpoint.
  - *Solution:* Delete `src/components/flightCardCondensed/CondensedMobileCard.tsx`; hide the Dashboard Cards / Condensed view toggle below `1287px` while preserving the user's saved `viewMode` state and cookie across window resizes; and update `FlightCardCondensed.tsx` / `DashboardClient.tsx` (for both active and archived past flights) so viewports `< 1287px` automatically render the responsive `FlightCard` grid and switch back to the Condensed Table at `>= 1287px`.
- **Eliminate Global Mutable Currency Singleton, `window.alert()`, & 200ms Polling Hacks**
  - *Problem:* `format.ts` relies on a module-scoped mutable `activeAppCurrency` variable; `FlightActionBar` ignores `loadingFlightId` (allowing double-click quota burn) and `useFlightActions` calls blocking `window.alert()` on errors; `useSearchProgress` runs an always-on `200ms` `setInterval` with unbounded `Set`/`Map` growth and `JSON.stringify` comparisons; and `DashboardClient` forces full `<EmailQueueModal>` remounts via `key={queueRefreshKey}`.
  - *Solution:* Pass configured currency explicitly via props/React context instead of mutating module globals; lift/wire `loadingFlightId` into `FlightActionBar` to disable in-flight buttons with spinner feedback and surface errors via non-blocking in-app toasts; refactor `useSearchProgress` so timers only run while active searches are visible and evict stale IDs; and replace `JSON.stringify` poll guards and forced modal key-remounts with clean state updates.
- **Timezone-Accurate History Grouping, `24h` Time Respect & `getTodayDateString` Alignment**
  - *Problem:* `useFlightHistory.ts` groups checks by UTC date (`toISOString().split('T')[0]`) while `HistoryCheckRow` renders local browser times in hardcoded 12h format (splitting evening checks into tomorrow's group and ignoring `settings.timeFormat`); `getTodayDateString(timezone)` ignores `timezone` on the client while `PUT /api/flights/[id]` hardcodes UTC.
  - *Solution:* Format and group history check dates/times, chart scrubber timestamps, and log timestamps consistently using `settings.timezone` and `settings.timeFormat` (`12h` vs `24h`), and unify `getTodayDateString(timezone)` across client and server.
- **Reusable `<ModalShell>`, `<RoutePairPills>`, Layover Hook Reuse & Dependency Cleanup**
  - *Problem:* Half of the app's modals render inline without portals while repeating backdrop/Escape/header/footer boilerplate (`!mt-0` hacks); `ConvertFlightModal.tsx` duplicates the multi-leg layover state machine and segmented toggle from `FlightModal`; 5 components copy-paste airport co-location pill JSX; `AirlineBadge` re-implements `Tooltip` without boundary clamping (`Tooltip.tsx` also ignores its `align` prop); `AlertThresholdsSection.tsx`, `RouteCorridorSummary`'s `compact` branch, `date-fns`, and `next-themes`/`ThemeProvider` are dead/redundant; and Flight/History modal inputs use `h-10` (`40px`) and `placeholder-zinc-500`.
  - *Solution:* Introduce a shared portaled `<ModalShell>` (Tier 1/2/3 + z-index support) and `<RoutePairPills>`, extract a shared `useConnectingLegs` hook + itinerary structure toggle used by both `FlightModal` and `ConvertFlightModal`, wrap `AirlineBadge` in `Tooltip`, delete `AlertThresholdsSection.tsx` + `ThemeProvider.tsx`, remove unused `date-fns` and `next-themes` from `package.json`, and bring all Dashboard, Card, and Modal controls to `min-h-[44px] sm:min-h-[38px]` and `placeholder-slate-500` compliance.

### Release v1.0.8
- **Eliminate Settings & Onboarding Initial Load / Tab-Switch Flicker**
  - *Problem:* `src/app/settings/layout.tsx` renders `<SettingsForm />` with `null` initial state while child tabs (`GeneralTab`, `DataSourcesTab`, `SchedulingTab`, `EmailScannerTab`, `SecurityTab`) and Onboarding steps (`CompletionStep`, `EmailScannerStep`, `SecurityStep`) fire independent client-side `useEffect` fetches on mount (`Loading...` placeholders, delayed scraper telemetry, and secondary layout shifts), unlike `dashboard/layout.tsx` which preloads state on the server.
  - *Solution:* Preload sanitized settings and tab/onboarding server snapshots in RSC layouts (`settings/layout.tsx` and `dashboard/layout.tsx`) and pass initial props down through `SettingsForm`, all Settings tabs/cards, and Onboarding steps so every element renders synchronously on first paint without loading flashes or duplicate mount fetches.
- **Extend Settings & Onboarding Toast Duration & Dismissal Controls**
  - *Problem:* Settings floating toasts and Onboarding feedback banners auto-dismiss after `3,500ms` (`3.5s`) with no manual close button or hover pause, cutting off longer validation and error messages before they can be read.
  - *Solution:* Increase auto-dismissal duration to `5,000ms` (`5s`) for success confirmations and `8,000ms` (`8s`) for error alerts, pause the dismissal timer on pointer hover/focus, and add a manual `X` dismiss button.
- **Render Footer Version Number Inside a Styled Pill**
  - *Problem:* `Footer.tsx` renders `FlightSentry vX.Y.Z` as plain muted link text, making the active build version blend into the footer bar rather than reading like a distinct status badge.  
  - *Solution:* Style the version link in `Footer.tsx` as a compact monochrome `DESIGN_GUIDE.md` pill (`bg-gunmetal-canvas border border-gunmetal-border rounded-md px-2.5 py-1 font-mono text-xs`) with hover states preserved.
  - Also, make the pill on the general settings pages. Stylize the pills. If Major out of date, make it red, if minor or patch out of date, make it yellow. on the footer, if clicked go to the general settings page, not the chanelog. Update the Design Guide for these new styles (following the current one for reds and yellows)
- While we are updaing the Design Guide, should we make it that ALL imports arent stacked? it bothers me that sometimes you stack them and other times you dont. WHY? what is the purpose? what is standard? what is best practice?

### Release v1.0.9: Production Prep
- **Add Google Flights Deep Links to Dev API Provider Tester**
  - *Problem:* `/api-test` (`ApiTestWorkspace.tsx` and `ParityComparisonPanel.tsx`) displays normalized fares and cross-provider comparisons without a direct link to verify the live search on Google Flights.
  - *Solution:* Generate Google Flights deep links via `buildGoogleFlightsUrl()` for the active test query (and individual route pairs when testing metro/multi-airport codes) so results can be verified directly against Google Flights in one click.
- **Exclude or Filter Missing-Provider Rows in Parity Comparisons**
  - *Problem:* `evaluateProviderParity()` and `ParityComparisonPanel.tsx` treat itineraries omitted by providers with smaller result sets (such as SearchApi.io) as parity failures, cluttering real field-level discrepancies (`price`, `stops`, `carrier`, `departureTime`, `arrivalTime`) with `Missing in <Provider>` rows.
  - *Solution:* Add a toggle in `ParityComparisonPanel.tsx` (and corresponding summary metrics) to hide or exclude rows missing from one or more providers so parity checks can focus strictly on flights returned in common across providers.
- **Expose Live Data Source Health, Availability & Rolling Quotas on Public Status API**
  - *Problem:* `GET /api/v1/system/status` only returns static configuration flags and basic usage counts, omitting overall routing availability, recent provider error states, and live OpenFareScraper health and rolling hourly/daily quota limits needed by external apps.
  - *Solution:* Extend `GET /api/v1/system/status` (and its OpenAPI schema) to pass through overall data-source availability, recent per-provider status/error summaries, and live OpenFareScraper health, pause/cooldown state, version status, and rolling hourly/daily remaining quotas.

### Release v1.1.0: Monolithic File Breakup, Shared Flight Domain Service & Folder Reorganization
*Scope: `src/services/**`, `src/app/api/flights/**`, `src/app/api/history/**`, `src/app/api/v1/**`, `src/components/**`, `src/utils/**`, `CHANGELOG.md`, `.github/announcements.json`*

- **Shared `src/services/flights/` Domain Layer & Thin API Controllers**
  - *Problem:* Business logic for flight creation, live discovery probes, updates, manual history logging, conversion, rebooking, and past-flight cleanup is duplicated across internal `/api/flights/*` (`/api/history/*`) and public `/api/v1/flights/*` routes (~1,200+ lines across route handlers), leading to validation and transaction drift.
  - *Solution:* Extract a cohesive `src/services/flights/` service layer (with SQLite transactions on all multi-table writes) so both internal `/api/*` and public `/api/v1/*` route files act strictly as thin auth + validation + serialization controllers; delete dead `src/app/api/flights/lookup/route.ts` and orphaned `src/app/dashboard/flights/edit/page.tsx`.
- **Single-Source OpenAPI Specification & Interactive Docs Viewer**
  - *Problem:* `openApiSpec.ts` (~755 lines) and `ApiReferenceViewer.tsx` (~525 lines) maintain two separate hardcoded copies of all 15 `/api/v1/*` endpoint definitions.
  - *Solution:* Split `openApiSpec.ts` into modular domain path/schema definitions under `src/services/publicApi/spec/` and derive `ApiReferenceViewer.tsx`'s endpoint list directly from that single source of truth.
- **Break Up Remaining Monolithic Utilities, Services & Components**
  - *Problem:* Several files exceed single-responsibility boundaries: `src/utils/validation.ts` (~705 lines), `src/utils/airlineThemes.ts` (~525 lines mixing themes with loyalty program rules), `src/utils/airline.ts` (~390 lines mixing carrier codes, schedule times, and `getDataSourceStatus`), `src/services/emailScanner/scannerService.ts` (~555 lines), `src/services/emailScanner/queueApplier.ts` (~405 lines), `src/components/flightModal/useFlightModalState.ts` (~695 lines), `src/components/flightModal/FlightIdentitySection.tsx` (~475 lines), `src/components/CarrierBreakdownTable.tsx` (~410 lines), and `src/components/priceChart/usePriceChartScales.ts` (~375 lines).
  - *Solution:* Decompose `validation.ts` into domain-scoped schema modules under `src/utils/validation/` (deriving `publicFlightPatchSchema` from shared base schemas); split loyalty compatibility into `loyaltyPrograms.ts`, schedule time helpers into `scheduleTime.ts`, and `getDataSourceStatus` into `dataSourceStatus.ts`; split `scannerService.ts` (envelope unwrapping vs. correlation vs. IMAP scan runner) and `queueApplier.ts` (per-event handlers); split `CarrierBreakdownTable` (mobile cards vs. desktop table) and `FlightIdentitySection` (route lookup banners); remove dead utility exports and the `src/utils/routeIntelligence.ts` shim; and group loose root files in `src/services/` and `src/components/` (`layout/`, `modals/`, `providers/`, etc.) into clean domain folders.
- **Repo Metadata & Announcement Hygiene**
  - *Problem:* `.github/announcements.json` ships with `"active": true` example banners, `CHANGELOG.md` has duplicate empty version headers, and `README.md` has stale version badge/typos.
  - *Solution:* Set all example entries in `.github/announcements.json` to `"active": false` and clean up duplicate headers in `CHANGELOG.md`.

### Release v1.1.1: Greenfield Database Schema Overhaul & Legacy Migration Purge (Fresh DB Reset)
*Scope: `src/db/schema.ts`, `src/db/init.ts`, `src/db/index.ts`, `src/db/*.ts`, `src/types/**`*

- **Delete All Legacy `ALTER TABLE` Migrations & Duplicate DDL Helpers**
  - *Problem:* `src/db/init.ts` executes 79 legacy `ALTER TABLE` statements, status/reset backfills, and duplicate `CREATE TABLE IF NOT EXISTS` blocks on startup, while 6 `src/db/*.ts` modules run redundant `ensure*Table()` checks.
  - *Solution:* Strip `src/db/init.ts` down to clean `db.exec(schema)` execution + idempotent singleton row seeding (`settings`, `auth_config`, `release_sync_state`), invoke initialization once inside `getDb()` in `src/db/index.ts`, and delete all `ensure*Table()` helpers across `src/db/*.ts` (designed for a clean fresh database start).
- **Purge Dead & Superseded Columns**
  - *Problem:* `settings` and `flights` still carry unused historical columns (`fliEnabled`, `fliPaused`, `operatingHoursStart`, `operatingHoursEnd`, `appriseUrl`, global `quotaResetDate`/`quotaResetDay` duplicating per-provider reset columns, and `includedAlliances`/`excludedAlliances` duplicating `includedAirlines`/`excludedAirlines`).
  - *Solution:* Remove all dead and superseded columns across `schema.ts`, `settings.ts`, `flights.ts`, Zod schemas, serializers, and TypeScript interfaces so each concept has exactly one canonical column.
- **Decouple `flights.status` (`Watching` | `Booked` | `Past`) from `flights.isPaused` & Nullable `nextCheckAt`**
  - *Problem:* Storing `'Paused'` inside `flights.status` overwrites whether a Manual/Points or paused flight is `Watching` vs. `Booked` (forcing UI components to guess from `purchasePrice || pnr`), and `nextCheckAt NOT NULL` forces fake `+365 days` sentinel timestamps onto non-automated flights.
  - *Solution:* Constrain `flights.status` strictly to `'Watching' | 'Booked' | 'Past'`, add `isPaused INTEGER NOT NULL DEFAULT 0`, make `nextCheckAt` nullable (`NULL` whenever `isPaused = 1`, `isManual = 1`, or `status = 'Past'`), and update scheduler/UI/API serializers to read `status` and `isPaused` directly without heuristics or fake dates.
- **Foreign Keys, `CHECK` Constraints, Indexes, SQL Pagination & Centralized `dataDir`**
  - *Problem:* `email_seen_messages` and `search_telemetry` lack foreign keys; hot queries on `flights`, `datasource_logs`, `email_seen_messages`, and `auth_webauthn_challenges` lack composite indexes; `flightDb.getAll()` runs 3 correlated subqueries per row; `historyDb.getByFlightId()` loads unbounded history into memory before JS slicing; log tables run `NOT IN` subqueries on every insert; and `/app/data` path resolution is duplicated across `db/index.ts`, `crypto.ts`, and `session.ts`.
  - *Solution:* Add missing `ON DELETE CASCADE` foreign keys, enum/boolean/`json_valid()` `CHECK` constraints, and composite indexes (dropping redundant `idx_api_keys_hash`); optimize `flightDb.getAll()`, SQL `LIMIT/OFFSET` pagination in `historyDb`, and indexed log pruning; split `src/types/index.ts` into domain type modules with strict `0 | 1` / `boolean` typing; and centralize `/app/data` + `DATABASE_PATH` resolution in a shared `src/utils/dataDir.ts` helper.

### Release v1.1.2: Production Prep
- Look for hacks
- Look for non stable components
- Look for monolthic files / lack of folder organization
- Look for security issues
- Look for things that do not follow best practices 
- Look for missing/deprecated/no longer used imports
- Look for duplicate components that should be reused instead
- Look for inconsistent theming or elements
- Look to clean up database alters, no one has old database, clean up to make it better
- Every above item should be its own phase, and then when developing a plan, reference previous findings
- Make a plan for another ai for fixes over next several releases, no fixes today. Be clear and concise.

### Release v1.1.3: Production Prep
- Remediations

### Release v1.1.4: Production Prep
- Remediations

### Release v1.1.5: Production Prep
- **Single-Container Consolidation & Entrypoint**
  - Combine `web` and `worker` into one container via a startup entrypoint script (`ENTRYPOINT` / `CMD` baked into `Dockerfile` so `docker run`, Unraid, and Portainer work out of the box) with automatic worker restart on unexpected exit, compiling the worker cleanly during build so `devDependencies` (`tsx`) are not required in the runtime image.
  - Respect dynamic `PORT` environment variables.
- **Graceful Shutdown & SQLite Integrity**
  - Handle `SIGTERM` and `SIGINT` across the entrypoint and `src/services/background.ts` to stop active loops/cron jobs, run `PRAGMA wal_checkpoint(TRUNCATE)`, and close SQLite cleanly without orphaned `-wal`/`-shm` files.
- **Healthcheck & Multi-Stage Non-Root Image**
  - Add an unauthenticated `GET /api/health` endpoint verifying SQLite read/write readiness and wire it to a `Dockerfile` `HEALTHCHECK`.
  - Refactor `Dockerfile` to a multi-stage build that strips build toolchains (`python3`, `make`, `g++`, `sqlite-dev`) and `devDependencies` from the final runtime image and drops privileges from `root` to `node` after initializing `/app/data`.
- **`/app/data` Permissions & Environment Config**
  - Exclude placeholder `.gitkeep` files from the container image and ensure `/app/data` initializes with writable permissions on first boot using the centralized `DATABASE_PATH` / `DATA_DIR` helper.
  - Update `docker-compose.yml` to a standard single-service example (`thebronway/flightsentry:latest`, `./data:/app/data`, port `4000:4000`).
  - Update `.env.example` to document optional self-hosted overrides (`PORT`, `TZ`, `DATABASE_PATH`, `TRUST_PROXY`, `ENCRYPTION_SECRET`, `AUTH_SESSION_SECRET`, `AUTH_USERNAME`, `AUTH_PASSWORD`).

### Release v1.1.6: Multi-Architecture Docker Builds & Core Regression Tests
- **Automated Multi-Arch CI/CD (`linux/amd64` & `linux/arm64`)**
  - Add a GitHub Actions workflow using `docker/setup-qemu-action`, `docker/setup-buildx-action`, and `docker/build-push-action` to build and push multi-architecture images (`linux/amd64`, `linux/arm64`) to Docker Hub (`thebronway/flightsentry`) on version tags.
  - Validate native `better-sqlite3` compilation and startup health checks on ARM64 (Raspberry Pi / ARM servers).
- **Automated Core Unit Test Suite**
  - Add lightweight unit tests (`node:test` or `vitest`) covering deterministic high-risk logic: 3-tier Email Scanner parsing, `evaluatePrice` threshold math, `calculateNextCheck` timezone scheduling, `googleFlightsUrl` encoding, and Zod validation schemas.

### Release v1.1.7
- Look for hacks
- Look for non stable components
- Look for monolthic files / lack of folder organization
- Look for security issues
- Look for things that do not follow best practices 
- Look for missing/deprecated/no longer used imports
- Look for duplicate components that should be reused instead
- Look for inconsistent theming or elements
- Look to clean up database alters, no one has old database, clean up to make it better
- Every above item should be its own phase, and then when developing a plan, reference previous findings
- Make a plan for another ai for fixes over next several releases, no fixes today. Be clear and concise.

### Release v1.1.8
- Remediations

### Release v1.1.9: Field Test Remediations
- Remediations

### Release v1.2.0: Public Release & Documentation Site Launch
- README finalize (logos, organization, link to website, concise overview)
- Final Pre-Launch Security Audit
- GitHub & Docker Hub Release
- Site Launch
  - User Guide, Quickstart Guide, and API Documentation
  - Sections and layout for both **FlightSentry** and **OpenFareScraper** (including API documentation)
  - Follow `DESIGN_GUIDE.md` (additional marketing/documentation elements permitted)
  - Capture updated product screenshots (no public demo or hosted version at launch)