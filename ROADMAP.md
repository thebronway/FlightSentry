# FlightSentry Roadmap

*Last updated: 2026-11-30*  
*Current Version: v1.0.2*

## Overview
This document tracks planned security hardening, stability fixes, component deduplication, architectural refactoring, database cleanup, and production release milestones for FlightSentry.

## Release Roadmap

### Release v1.0.3: Auth, Middleware, Session & Security Core
*Scope: `src/middleware.ts`, `src/services/auth/*`, `src/app/api/auth/*`, `src/app/dashboard/layout.tsx`, `src/app/settings/layout.tsx`, `src/app/api-test/page.tsx`, `src/app/email-test/page.tsx`, `src/components/auth/*`, `next.config.js`, `docker-compose.yml`*

- **Internal API Scope Enforcement (Privilege Escalation Fix)**
  - *Problem:* `authenticateApiRequest()` and `requireApiAuth()` accept `fss_live_...` Bearer keys ahead of session cookies on internal `/api/*` routes without checking scopes, allowing a `read`-only widget API key to modify settings, delete flights, or change/disable admin credentials.
  - *Solution:* Restrict internal `/api/*` endpoints strictly to browser session authentication (or `disabled` local mode), keeping Bearer API keys scoped exclusively to `/api/v1/*` via `requirePublicApiAuth()`.
- **Middleware Self-Fetch Loop Removal & Server-Side Auth Guards**
  - *Problem:* `src/middleware.ts` makes a loopback HTTP `fetch` to `/api/auth/session` on every page navigation, fails open (`NextResponse.next()`) if that fetch errors, and contains a dead `isPublicApiPath` conditional. Meanwhile, server layouts (`dashboard/layout.tsx`, `settings/layout.tsx`, `api-test/page.tsx`, `email-test/page.tsx`) query SQLite without verifying `getServerAuthSnapshot()` first.
  - *Solution:* Remove the loopback HTTP self-fetch and dead `/api/` branch from `src/middleware.ts`; enforce authoritative session checks and `/login` redirects inside server layouts/pages using `getServerAuthSnapshot()` (or lightweight Edge Web Crypto cookie verification paired with server layout checks so pages never fail open).
- **CSRF & Content-Type Protection on State-Changing Routes**
  - *Problem:* Cookie-authenticated (and auth-disabled local mode) `POST`/`PUT`/`PATCH`/`DELETE` routes under `/api/*` do not validate `Origin`/`Host` alignment or require `application/json` content types, leaving local/authenticated instances exposed to cross-origin form/fetch mutations.
  - *Solution:* Enforce same-origin `Origin`/`Host` header verification and `Content-Type: application/json` validation inside the shared internal API guard for all state-changing methods.
- **Trusted-Proxy IP Resolution & Persistent API Key Rate Limiting**
  - *Problem:* `getClientIp()` unconditionally trusts the leftmost `X-Forwarded-For` value, allowing attackers to spoof headers and bypass login brute-force lockouts; `apiKeyRateLimit.ts` stores `/api/v1/*` rate-limit buckets in an ephemeral in-memory `Map` lost on restart.
  - *Solution:* Gate `X-Forwarded-For` / `X-Real-IP` parsing behind an explicit `TRUST_PROXY` environment flag (falling back safely when unset), apply the same trusted-host rules to `X-Forwarded-Host` / `X-Forwarded-Proto` in `session.ts` and `webauthn.ts`, and back API key rate limiting with SQLite (or bounded SQLite window counters).
- **Unauthenticated Metadata Leak, WebAuthn Hardening & `process.env` Cleanup**
  - *Problem:* Unauthenticated `GET /api/auth/session` responses expose the configured admin `username` and `envManaged` flags; WebAuthn verification hardcodes `requireUserVerification: false` with uncapped challenge rows; `auth.ts` and `session.ts` mutate unused `__FLIGHTSENTRY_AUTH_*` keys on `process.env`; `LoginForm.tsx` uses `text-xl` instead of canonical `text-2xl` on its `<h1>` and duplicates `isRawIpHostname()` with `PasskeysCard.tsx`.
  - *Solution:* Redact `username`, `envManaged`, and session config fields from unauthenticated `/api/auth/session` responses, cap stored WebAuthn challenge rows, remove all `__FLIGHTSENTRY_AUTH_*` `process.env` mutations, extract a shared hostname/IP helper, and align `/login` typography to `DESIGN_GUIDE.md`.
- **HTTP Security Headers, `next.config.js` Cleanup & Dev Tester Default**
  - *Problem:* Responses lack standard security headers (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`), `next.config.js` still lists removed `'node-libcurl'` while omitting `'node-ical'` / `'aviation-codes'`, and `docker-compose.yml` enables `ENABLE_API_TESTER=true` by default in production.
  - *Solution:* Configure security headers in `next.config.js`, replace `'node-libcurl'` with active native/server packages in `serverComponentsExternalPackages`, and remove `ENABLE_API_TESTER=true` from `docker-compose.yml`.

### Release v1.0.4: Provider Adapters, Search Router, Scheduler & Notifications
*Scope: `src/services/datasource.ts`, `src/services/serpapi.ts`, `src/services/searchapi.ts`, `src/services/openFareScraper.ts`, `src/services/flightLookup.ts`, `src/services/scheduler.ts`, `src/services/background.ts`, `src/services/evaluator.ts`, `src/services/searchTelemetry.ts`, `src/services/notifications/**`, `src/utils/googleFlightsUrl.ts`*

- **Outbound Request Timeouts Across All Providers & Notification Channels**
  - *Problem:* `serpapi.ts`, `searchapi.ts`, webhook channels (`discord.ts`, `slack.ts`, `generic.ts`), and `smtp.ts` make network requests without timeouts, allowing a single unresponsive upstream socket to hang the sequential background worker indefinitely.
  - *Solution:* Add explicit `AbortSignal.timeout()` budgets to `serpapi.ts`, `searchapi.ts`, and all webhook `fetch` calls, and configure `connectionTimeout`, `greetingTimeout`, and `socketTimeout` on the Nodemailer transport in `smtp.ts`.
- **Provider Adapter Deduplication & Secret Redaction**
  - *Problem:* `serpapi.ts`, `searchapi.ts`, and `openFareScraper.ts` triplicate ~250 lines of `FlightNumber` leg matching, `monitorRouteAlternatives` filtering, and `Route` candidate post-filtering; `serpapi.ts` and `searchapi.ts` also use loose `any` payload types and do not scrub `?api_key=` query parameters from thrown network errors before writing to `datasource_logs`.
  - *Solution:* Extract a shared, strongly typed post-query itinerary matching and filtering pipeline used by all three adapters, centralize URL/token secret redaction across all provider error paths, and document named wire-field constants in `googleFlightsUrl.ts`.
- **Supported Route Lookup Providers Only (`flightLookup.ts`)**
  - *Problem:* `flightLookup.ts` spoofs a Chrome User-Agent to scrape DuckDuckGo HTML search snippets with regexes and query undocumented Flightradar24 internal web endpoints.
  - *Solution:* Remove the DuckDuckGo HTML scraper and spoofed-UA FR24 web scrape from `flightLookup.ts`, relying strictly on legitimate keyless aviation APIs (HexDB v2 and ADSBDB) with clean fallback messaging when a route must be entered manually.
- **Cross-Process Check Leasing, Transactional Evaluation & Side-Effect-Free `GET`s**
  - *Problem:* `getNextDueFlight()` and manual `/check` routes do not atomically claim/lock in-flight checks (risking duplicate simultaneous checks between `web` and `worker`); `evaluatePrice()` updates `flights` and inserts `price_history` outside a transaction; `GET` endpoints and `DashboardLayout` mutate DB state by running `expireOldFlights()` and telemetry pruning on read requests.
  - *Solution:* Add an atomic in-flight check lease/guard so manual and scheduled checks cannot collide on the same flight, wrap `evaluatePrice()` writes in a SQLite transaction, move expiration and `search_telemetry` pruning strictly to background/scheduled maintenance tasks so `GET` routes and RSC renders are read-only, and clean up unused/mid-file imports in `scheduler.ts`, `background.ts`, and `notifications/index.ts` (retiring the `src/services/apprise.ts` shim).
- **Notification Template Escaping, Currency Bug Fix & Deduplication**
  - *Problem:* `priceDropAlert.ts` and `priceIncreaseAlert.ts` omit the `currency` argument on multiple `formatCurrency()` calls (causing server-dispatched alerts for EUR/GBP/CAD flights to render as `$` USD), interpolate airline/route/PNR strings into HTML emails without escaping (`escapeHtml`), and duplicate 80% of their competitor-table and `resolveBaseUrl` logic.
  - *Solution:* Extract shared HTML-escaping, `resolveBaseUrl`, and competitor-summary helpers across `notifications/templates/`, and pass explicit `currency` parameters to every `formatCurrency()` call.

### Release v1.0.5: Settings, Encrypted Secrets at Rest, SSRF Guards & Onboarding Reuse
*Scope: `src/components/SettingsForm.tsx`, `src/components/settings/**`, `src/components/onboarding/**`, `src/app/api/settings/**`, `src/services/emailScanner/crypto.ts`, `public/favicon/site.webmanifest`*

- **Encrypt Settings Credentials at Rest & Mask Secrets in Client Responses**
  - *Problem:* `serpApiKey`, `searchApiKey`, `openfareScraperApiKey`, `smtpPass`, and webhook URLs are stored in plaintext in SQLite and returned unmasked by `GET /api/settings` (and serialized into `dashboard/layout.tsx` RSC HTML); `crypto.ts` also accepts 1-character `ENCRYPTION_SECRET` values.
  - *Solution:* Generalize the AES-256-GCM utility (enforcing minimum entropy when `ENCRYPTION_SECRET` is provided) to encrypt sensitive provider keys, webhook URLs, and `smtpPass` at rest; return masked secret indicators (`hasSerpApiKey`, masked placeholders, etc.) from `GET /api/settings` and SSR preloads while decrypting secrets strictly inside server-side services.
- **SSRF & Credential-Leak Validation on Settings & Test Endpoints**
  - *Problem:* Webhook URL fields in `settingsSchema` only check `z.string().url()` (permitting non-HTTP schemes and cloud metadata IPs), `POST /api/settings/test-notification` bypasses Zod validation completely, and `POST /api/settings/test-scraper` forwards the saved scraper API key if a caller supplies a different `openfareScraperUrl` without a new key.
  - *Solution:* Validate `POST /api/settings/test-notification` with Zod, enforce HTTPS and official hostnames on Discord/Slack webhooks, enforce `safeHttpUrlSchema` + cloud-metadata/self-loopback IP blocking on `genericWebhookUrl`, `openfareScraperUrl`, `appBaseUrl`, SMTP hosts, and IMAP hosts, and require re-entering the API key whenever testing an unsaved scraper URL.
- **Partial `PATCH` Autosaves, Stale-Blur Fix & Toast Error Formatting**
  - *Problem:* `SettingsForm.tsx` and `QuotaRibbon.tsx` `PUT` the entire 50-field `settings` object on every toggle (clobbering concurrent worker updates like `circuitBreakerUntil` or `roundRobinIndex`), child `onBlur` handlers pass stale `settings` props before state commits, toast `setTimeout`s are not cleaned up on unmount, and Zod validation arrays render as `[object Object]` in error toasts.
  - *Solution:* Support partial field updates (`PATCH` / partial `SET` clauses in `settingsDb.update`) so autosaves only send modified fields, pass committed values directly into save callbacks on blur/change, track toast timers via refs, normalize API error messages to strings, and relocate `PastFlightsRetentionCard.tsx` from `settings/general/` to `settings/scheduling/`.
- **Consolidate Onboarding Wizard Steps Onto Shared Settings Card Components**
  - *Problem:* `DataSourcesStep.tsx`, `NotificationsStep.tsx`, `SearchPreferencesStep.tsx`, `SchedulingStep.tsx`, `GeneralStep.tsx`, and `SecurityStep.tsx` duplicate ~1,500 lines of provider cards, SMTP presets, `$`/`%` threshold toggles, cadence schedule calculators, points chips, and password rules already built in `src/components/settings/**`, and declare unused props (`onSkipToSettingsLater`, `onStartTour`, `onSkipAll`).
  - *Solution:* Refactor the Onboarding steps to compose and reuse the existing `src/components/settings/**` card components (with optional compact/onboarding props where helpful), deleting the duplicated onboarding form implementations and unused step props.
- **Asset Fixes & `DESIGN_GUIDE.md` Compliance Across Settings & Onboarding**
  - *Problem:* `OnboardingModal.tsx` references non-existent `/FlightSentry-Main-icon-sm.png`; `public/favicon/site.webmanifest` has broken icon paths and blank app names; Settings and Onboarding inputs/badges contain `placeholder-zinc-500`, sub-`44px` mobile controls, `text-[10px]` inline status pills beside `text-sm` labels, and missing `cursor-pointer` classes.
  - *Solution:* Point `OnboardingModal.tsx` to `/FlightSentry-icon-sm.png`, fix paths and metadata in `site.webmanifest`, delete unused `UnsavedChangesModal.tsx`, and standardize all Settings and Onboarding inputs, buttons, and inline status badges to `DESIGN_GUIDE.md` v1.2.

### Release v1.0.6: Email Scanner, `.eml` Import & Review Queue
*Scope: `src/services/emailScanner/**`, `src/components/emailQueue/**`, `src/components/emailImport/**`, `src/components/settings/emailScanner/**`, `src/app/api/email-scanner/**`, `src/app/api/email-queue/**`*

- **Cross-Process IMAP Scan Locking & Deterministic UID Batching**
  - *Problem:* `isEmailScanRunning` in `background.ts` is an in-memory worker flag, so clicking **Scan Now** (`POST /api/email-scanner/scan`) in the `web` container runs concurrently against the same IMAP accounts and `lastUid` cursor; `fetchNewMessages()` also relies on streaming order when breaking at `maxMessages = 50`.
  - *Solution:* Coordinate per-account or global scan locks via SQLite (with stale-lock timeout recovery) so manual and scheduled scans never overlap across `web` and `worker`, and sort/bound fetched UIDs deterministically before advancing `lastUid`.
- **Transactional Queue Application & Clean `flight.notes` Handling**
  - *Problem:* `applyEmailQueueItem()` executes multi-table `flights`, `price_history`, and `email_queue` writes without a SQLite transaction, and repeatedly concatenates system audit strings (`Imported from email... | Schedule change...`) onto the user's free-text `flight.notes` field.
  - *Solution:* Wrap each queue item application (`new_booking`, `rebook`, `schedule_change`, `cancellation`) in an atomic `db.transaction()`, and store email-import provenance strictly in `price_history.metadata` rather than mutating user-authored `flight.notes` (adding a `.max(2000)` bound to `notes` schemas).
- **Parser Cleanup, Unused Imports & `DESIGN_GUIDE.md` Compliance**
  - *Problem:* `schemaOrgParser.ts` duplicates transaction-date parsing from `textPreprocessor.ts`; `textPreprocessor.ts` retains dead `decodeHtmlEntities()`; `pointsMatcher.ts` has an unused `isPointsCurrency` import; `ParsedEmailPreview.tsx` uses a multi-line `lucide-react` import violating Section 7 of `DESIGN_GUIDE.md`; and `ImapAccountModal`, `ImapAccountCard`, `EmailScannerTab`, `EmailQueueModal`, and `EmailQueueItemCard` use non-standard primary button colors (`bg-gunmetal-border` instead of Translucent Slate Glass) and sub-`44px` checkboxes/controls on mobile.
  - *Solution:* Deduplicate transaction-date and non-airport stopword helpers, remove dead functions/imports, collapse `lucide-react` imports to a single line, and align all Email Scanner & Queue modals/cards to `DESIGN_GUIDE.md` button variants and `44px` mobile touch targets.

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

### Release v1.0.8: Monolithic File Breakup, Shared Flight Domain Service & Folder Reorganization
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

### Release v1.0.9: Greenfield Database Schema Overhaul & Legacy Migration Purge (Fresh DB Reset)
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

### Release v1.0.10: Production Prep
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

### Release v1.0.11: Multi-Architecture Docker Builds & Core Regression Tests
- **Automated Multi-Arch CI/CD (`linux/amd64` & `linux/arm64`)**
  - Add a GitHub Actions workflow using `docker/setup-qemu-action`, `docker/setup-buildx-action`, and `docker/build-push-action` to build and push multi-architecture images (`linux/amd64`, `linux/arm64`) to Docker Hub (`thebronway/flightsentry`) on version tags.
  - Validate native `better-sqlite3` compilation and startup health checks on ARM64 (Raspberry Pi / ARM servers).
- **Automated Core Unit Test Suite**
  - Add lightweight unit tests (`node:test` or `vitest`) covering deterministic high-risk logic: 3-tier Email Scanner parsing, `evaluatePrice` threshold math, `calculateNextCheck` timezone scheduling, `googleFlightsUrl` encoding, and Zod validation schemas.


### Release v1.1.0: Public Release & Documentation Site Launch
- README finalize (logos, organization, link to website, concise overview)
- Final Pre-Launch Security Audit
- GitHub & Docker Hub `v1.1.0` Release
- Site Launch
  - User Guide, Quickstart Guide, and API Documentation
  - Sections and layout for both **FlightSentry** and **OpenFareScraper** (including API documentation)
  - Follow `DESIGN_GUIDE.md` (additional marketing/documentation elements permitted)
  - Capture updated product screenshots (no public demo or hosted version at launch)