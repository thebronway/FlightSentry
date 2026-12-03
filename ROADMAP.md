# FlightSentry Roadmap

*Last updated: 2026-12-02*  
*Current Version: v1.0.17*

## Overview
This document tracks planned security hardening, stability fixes, component deduplication, architectural refactoring, database cleanup, and production release milestones for FlightSentry.

## Release Roadmap

## Release Roadmap

### Release v1.0.18: Worker & CI Hardening, Domain & Email Queue Fixes, Security & Schema Polish
- **Worker Dependency Packaging, Extended CI Smoke Test, Node 24 Actions & Middleware Removal**
  - *Problem:* `build:worker` marks `imapflow`, `mailparser`, `node-ical`, and `aviation-codes` as `--external`, relying on Next.js standalone output (`.next/standalone/node_modules`) to include every transitive dependency needed by `dist/worker.cjs`—and `.github/workflows/docker-publish.yml` only smoke-tests `GET /api/health` on the web server without verifying that the background worker stays running. Additionally, `.github/workflows/docker-publish.yml` and `.github/workflows/export-openapi.yml` use older Node 20 action versions that trigger GitHub Actions Node 20 deprecation warnings, and `src/middleware.ts` runs a no-op `NextResponse.next()` on every request.
  - *Proposed Solution:* Bundle pure-JS worker dependencies directly into `dist/worker.cjs` (keeping native `better-sqlite3` external) and update the Docker smoke test in `.github/workflows/docker-publish.yml` to verify `dist/worker.cjs` boots cleanly without crash-looping or `MODULE_NOT_FOUND` errors alongside `GET /api/health`. Upgrade both GitHub Actions workflows to Node 24-native action releases (`actions/checkout@v6`, `actions/setup-node@v6` with `package-manager-cache: false` and `node-version: '20'`, `docker/setup-qemu-action@v4`, `docker/setup-buildx-action@v4`, `docker/login-action@v4`, `docker/metadata-action@v6`, and `docker/build-push-action@v7`), and delete the no-op `src/middleware.ts`.
- **Require Price / Points on `new_booking` Email Queue Approvals & Fix Rebook / Booked Status Logic**
  - *Problem:* While staging price-less confirmation or `.ics` emails into the Email Review Queue is useful, approving a `new_booking` item with `price = null` or `<= 0` creates a `$0` Booked flight with no valid benchmark for rebooking drop alerts or delta calculations. Additionally, `FlightCabinBadges.tsx` and `FlightStatBadges.tsx` calculate Rebook Savings as `flight.baselinePrice - flight.purchasePrice` instead of `flight.originalPurchasePrice - flight.purchasePrice` (showing false savings when a watched flight is converted below its initial watch price, or hiding real savings if bought above baseline); `FlightActionBar.tsx`, `HistoryModal.tsx`, `HistoryModalHeader.tsx`, and `formDefaults.ts` still infer booked status from `purchasePrice > 0` instead of `flight.status === 'Booked'`; and `applyScheduleChangeEvent` updates `departureDate` without recalculating `nextCheckAt`.
  - *Proposed Solution:* Keep `price` optional during Email Scanner parsing/staging, but require `price > 0` in `applyNewBookingEvent` (`src/services/emailScanner/appliers/newBooking.ts`) before a `new_booking` item can be applied—matching `applyRebookEvent`—and surface a clear `"Price Required — Edit Before Adding"` notice/action on `EmailQueueItemCard.tsx` when `item.eventType === 'new_booking'` has no price so users enter their paid fare or points in `EmailQueueEditModal`. Update `FlightCabinBadges.tsx` and `FlightStatBadges.tsx` to compute Rebook Savings strictly from `originalPurchasePrice > purchasePrice`; align `FlightActionBar.tsx`, `HistoryModal.tsx`, `HistoryModalHeader.tsx`, and `formDefaults.ts` to check `flight.status === 'Booked'` (using `purchasePrice > 0 || pnr` fallback strictly for `Past` flights); and recalculate `nextCheckAt` via `calculateNextCheck()` in `applyScheduleChangeEvent` when an active automated flight's `departureDate` changes.
- **DNS-Resolved SSRF Protection, Bodyless Mutation CSRF Check & Upload Guards**
  - *Problem:* `isBlockedSsrfHost()` blocks literal loopback and cloud-metadata IP strings but does not resolve DNS hostnames, allowing wildcard/rebinding domains (e.g., `127.0.0.1.nip.io`) to resolve to blocked internal addresses at connection time. Additionally, `validateInternalMutationRequest()` skips `Origin`/`Referer` verification when both headers are absent on empty-body `POST`/`DELETE` requests, `auth_login_attempts` never prunes aged IP rows, `.eml` endpoints parse JSON before checking `Content-Length`, and `next.config.js` lacks `Content-Security-Policy` frame/form restrictions.
  - *Proposed Solution:* Add an async `assertSafeResolvedHost()` DNS check (`dns.promises.lookup(..., { all: true })` verifying all resolved A/AAAA records against `isBlockedSsrfHost()`) prior to outbound connections in `openFareScraper.ts`, `generic.ts`, `smtp.ts`, and `imapClient.ts` (preserving private LAN IPs and Docker service names); require a valid same-origin `Origin`, `Referer`, or `Sec-Fetch-Site: same-origin` header on authenticated session mutations when `auth_config.enabled === 1`; prune `auth_login_attempts` rows older than 7 days; reject oversized `Content-Length` headers upfront on `.eml` routes; and add `Content-Security-Policy: frame-ancestors 'none'; base-uri 'self'; form-action 'self'` in `next.config.js`.
- **Aviation Code Fixes (`9W`/`6E` & `DJT`), Action Error Toasts & Greenfield Schema Polish**
  - *Problem:* `normalizeAirlineCode()` in `src/utils/airline.ts` has a double-escaped `\\d[A-Z]` regex literal that misses digit-leading IATA carrier codes (e.g., `9W`, `6E`); `aviationValidator.ts` relies solely on the static `aviation-codes` package which predates Palm Beach's `DJT` IATA code (kept alongside `PBI` in `coLocations.ts`); `useFlightActions.checkNow` does not invoke `onError` when a manual live check fails (and Past flight cards omit `onActionError`); and `src/db/schema.ts` lacks numeric `CHECK` constraints, a `price_history.status` enum check, and a `(status, departureDate)` index.
  - *Proposed Solution:* Fix `\d[A-Z]` in `normalizeAirlineCode()` with unit tests; add a `SUPPLEMENTAL_IATA_AIRPORTS` allowlist containing `'DJT'` in `aviationValidator.ts` (keeping both `'PBI'` and `'DJT'` in `coLocations.ts`) with parser tests; call `onError?.(checkError)` in `useFlightActions.checkNow` and pass `onActionError` to Past flight cards in `DashboardClient.tsx`; add non-negative/range `CHECK` constraints, `price_history.status` enum `CHECK`, and `idx_flights_status_departure` to `src/db/schema.ts`; and wrap insert+prune pairs in `logsDb`, `emailScanLogsDb`, `apiRequestLogsDb`, and `searchTelemetryDb.pruneStale` inside `db.transaction()`.

---

### Release v1.0.19: Deduplication, Dashboard Decomposition & Final `DESIGN_GUIDE.md` Polish
- **Shared `<FloatingToast>`, Shared Check Finalizer & Preload Summary Reuse**
  - *Problem:* `SettingsForm.tsx`, `OnboardingModal.tsx`, and `DashboardClient.tsx` maintain three separate floating toast implementations; `scheduler.ts` (`processNextFlight`) and `checkFlight.ts` (`runLiveFlightCheck`) duplicate post-search circuit-breaker, quota-increment, schedule-time, and price-evaluation logic; `dashboard/layout.tsx` and `serverPreload.ts` duplicate `getPastFlightsSummary()` cutoff queries; and `SystemBanners.tsx` + `SafeRichText.tsx` duplicate `isSafeHttpUrl()`.
  - *Proposed Solution:* Extract a shared `<FloatingToast>` component and `useToast()` hook (with hover/focus timer pause and optional `document.body` portal) used across Settings, Onboarding, and Dashboard; extract a shared post-search finalizer helper used by both `processNextFlight()` and `runLiveFlightCheck()`; call `getPastFlightsSummary()` in `dashboard/layout.tsx` and `serverPreload.ts`; and centralize `isSafeHttpUrl()`.
- **Decompose `DashboardClient.tsx` & Remove Re-Export Shims and Unused Props**
  - *Problem:* `DashboardClient.tsx` (~530 lines) combines URL route-modal resolution, filter/sort/view toolbar rendering, active/past flight grids, and modal mounts in a single file; `src/services/emailScanner/crypto.ts` and `src/services/publicApi/openApiSpec.ts` are pure re-export shims; `searchTelemetry.ts` retains an unused `web_search` label; and `FlightIdentitySection`, `WebhookChannelCard`, and `SmtpChannelCard` declare unused props (`isBooked`, `status`).
  - *Proposed Solution:* Extract `DashboardToolbar.tsx` and `useDashboardRouteModal.ts` from `DashboardClient.tsx`; retire `emailScanner/crypto.ts` and `publicApi/openApiSpec.ts` in favor of direct imports; and remove the dead `web_search` label and unused `isBooked` / `status` component props.
- **Final Mobile `44px` Touch Targets, `<SettingsSelect>`, Imports & Markdown Cleanup**
  - *Problem:* `ActiveSessionsCard`, `ApiKeysCard`, `HistoryStopFilterBar`, `CreateApiKeyModal`, `PasskeysCard`, `CompletionStep`, and `ProviderSelectionGrid` contain mobile buttons/inputs (`min-h-[36px]`–`min-h-[40px]`) below the `44px` mobile floor in `DESIGN_GUIDE.md` Section 6; `CreateApiKeyModal` uses an unstyled native `<select>`; `PriceChart.tsx` uses `#4ade80` instead of canonical `emerald-400` (`#34d399`); `tests/**/*.test.ts` use multi-line named imports; and `CHANGELOG.md` has a duplicate `### Release v1.0.13` heading (plus verify `DESIGN_GUIDE.md` code fences have no template escaping artifacts).
  - *Proposed Solution:* Standardize remaining `< sm` interactive controls to `min-h-[44px]`, replace the native `<select>` in `CreateApiKeyModal` with `<SettingsSelect>`, update the `PriceChart` floor dot hex to `#34d399`, collapse multi-line named imports in `tests/**/*.test.ts`, remove the duplicate `### Release v1.0.13` heading in `CHANGELOG.md`, and clean up any code-fence escaping in `DESIGN_GUIDE.md` if present.

### Release v1.0.20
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

### Release v1.0.21
- Remediations

### Release v1.0.22: Field Test Remediations
- Remediations

### Release v1.1.0: Public Release & Documentation Site Launch
- README finalize (logos, organization, link to website, concise overview)
- Final Pre-Launch Security Audit
- GitHub & Docker Hub Release
- Site Launch
  - User Guide, Quickstart Guide, and API Documentation
  - Sections and layout for both **FlightSentry** and **OpenFareScraper** (including API documentation)
  - Follow `DESIGN_GUIDE.md` (additional marketing/documentation elements permitted)
  - Capture updated product screenshots (no public demo or hosted version at launch)