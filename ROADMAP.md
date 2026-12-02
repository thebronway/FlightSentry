# FlightSentry Roadmap

*Last updated: 2026-12-02*  
*Current Version: v1.0.11*

## Overview
This document tracks planned security hardening, stability fixes, component deduplication, architectural refactoring, database cleanup, and production release milestones for FlightSentry.

## Release Roadmap

### Release v1.0.12: Onboarding UX, Context-Aware Wizard Navigation & Provider Key Verification
- **Feature-Focused Onboarding Splash Page**
  - *Problem:* The current onboarding welcome screen focuses too heavily on listing the settings tabs users are about to configure rather than explaining what FlightSentry actually does and how the core workflow operates.
  - *Proposed Solution:* Redesign the onboarding splash page (`WelcomeStep.tsx`) to walk new users through FlightSentry's core value and lifecycle—tracking routes or specific flights, converting watched flights to booked, catching post-purchase rebooking savings, and importing confirmations via email. Keep the setup preview brief, simply noting that the following steps will walk through key settings (data sources, scheduling, alerts, and optional integrations) to get the most out of the app.
- **In-Place Onboarding Launch & Context-Aware Exit / Navigation (`Settings` vs. `Dashboard`)**
  - *Problem:* Clicking **Launch Setup Wizard** in **Settings → General** currently navigates to `/dashboard/onboarding`, forcing Next.js to unmount the Settings layout and visibly flash the Dashboard in the background before `OnboardingModal` appears. Additionally, first-run instances visiting `/dashboard` wait for a client-side `useEffect` before redirecting to `/dashboard/onboarding`, and closing the modal always routes to `/dashboard` regardless of where the user opened it.
  - *Proposed Solution:* Allow `OnboardingModal` to open directly in-place over `SettingsForm` using its already-preloaded settings, scraper health, IMAP, and security state with zero background route swap, and make exit controls context-aware:
    - When opened from **Settings**: clicking `X` or **Back to Settings** closes the modal in place and stays on `/settings/*` (syncing any auto-saved edits), clicking a step's `Settings → ...` header link switches directly to that Settings tab and closes the modal, and clicking **Finish & Open Dashboard** on the final step navigates to `/dashboard`.
    - When opened from **Dashboard** (or first-run boot): perform the `onboardingCompleted === 0` redirect server-side in `dashboard/layout.tsx` to eliminate first-run flash, keep `X` and **Set up in Settings later** exiting cleanly to `/dashboard` (with **Set up in Settings later** navigating to `/settings/general` if desired or dismissing to `/dashboard`), and have **Finish & Open Dashboard** close onto `/dashboard`.
- **Zero-Quota Data Source Connection & API Key Testing**
  - *Problem:* Users currently have no way to verify that their SerpAPI or SearchApi.io API keys are valid without running a live flight search and burning a query credit. Additionally, the OpenFareScraper "Test & Refresh" button inside the onboarding modal does not respond reliably when clicked before blur/save.
  - *Proposed Solution:* Add a zero-quota connection test endpoint and inline **Test** / **Verify** action for SerpAPI and SearchApi.io in both **Settings → Data Sources** and the **Onboarding** wizard using each provider's free account-info endpoint (verifying key validity and remaining account searches without consuming search quota), modeled after the notification webhook and IMAP verify flows. Fix the OpenFareScraper "Test & Refresh" action inside Onboarding so all three providers share a consistent, responsive verify-and-save experience in both Onboarding and Settings.
- **Eliminate API Key Masking Flicker**
  - *Problem:* When entering or editing API keys in Onboarding and **Settings → Data Sources**, the input immediately swaps the entered key for a fixed-length placeholder of masked dots on save/blur, causing a jarring visual length jump.
  - *Proposed Solution:* Stabilize masked secret input state across provider and credential cards so saved keys display a consistent masked state without visibly jumping between the raw key length and placeholder dots during typing, blur-saving, or parent re-renders.
- **Require Starting Points Rate for Manual / Points Watched Flights**
  - *Problem:* When creating a watched flight in Points / Miles mode, the "Baseline / Starting Points Rate" field is currently optional, allowing flights to be created with a `0 pts` baseline and no usable benchmark for tracking price changes.
  - *Proposed Solution:* Make "Baseline / Starting Points Rate" required (`> 0`) in both client validation (`FlightModal` / `PricingAndAlertsSection`) and server validation (`createFlight` / Zod schemas) when watching a points/miles flight—matching manual cash watches so every tracked points flight starts with a valid benchmark.

### Release v1.0.13: Read-Path Purity, Status Consistency & Dead Code Cleanup
- **Eliminate Database Writes Inside Read-Only `GET` Routes & SSR Preloads**
  - *Problem:* `GET /api/settings` and `preloadSettingsData()` still mutate SQLite (`settingsDb.update({ timezone: containerTz })`) during read requests and Server Component renders when `timezone === 'UTC'`, even though `initDb()` already seeds `timezone` from `process.env.TZ`. Similarly, `GET /api/v1/system/status` calls `checkAndResetQuota(settings)`, causing a `read`-scoped API key request to execute `UPDATE` statements on `settings`.
  - *Proposed Solution:* Remove timezone mutation side effects from `GET /api/settings` and `preloadSettingsData()`, and evaluate quota reset state Purely/Read-Only inside `GET /api/v1/system/status` (leaving actual `settingsDb.resetProviderUsage()` writes strictly to the background worker and active check/mutation flows).
- **Authoritative `flight.status` Checks Across Serializers, Correlators & Dashboard Filters**
  - *Problem:* Following the greenfield `status` (`Watching` | `Booked` | `Past`) vs. `isPaused` split, `DashboardClient.tsx`, `serializePublicFlightSummary()`, and `eventCorrelator.ts` still rely on legacy heuristics (`Boolean(purchasePrice > 0 || pnr)`) to infer whether an active flight is Booked—causing Booked flights imported from emails without a listed price (`purchasePrice = null`) to be misclassified as `Watching` in `/api/v1/flights` summaries.
  - *Proposed Solution:* Treat `flight.status === 'Booked'` as the single source of truth for active flights across `flightSerializer.ts`, `DashboardClient.tsx`, `FlightCard`, `CondensedFlightRow`, and `eventCorrelator.ts`, reserving `purchasePrice || pnr` fallback inspection strictly for archived `Past` flights when filtering historical Watching vs. Booked views.
- **Email Queue Parser Badge Mapping Fix**
  - *Problem:* `EmailQueueItemCard.tsx` renders the parser source badge using a binary check (`item.parserSource === 'schema_org' ? 'Schema.org' : 'Heuristic'`), mislabeling events extracted via HTML Microdata (`schema_org_microdata`) or iCalendar attachments (`ics`) as `Heuristic`.
  - *Proposed Solution:* Map all four `EmailParserSource` values (`schema_org`, `schema_org_microdata`, `ics`, `heuristic`) to accurate display labels in `EmailQueueItemCard.tsx`, matching `ParsedEmailPreview.tsx`.
- **Remove Remaining Unused Imports, Dead Helpers & Stale Props**
  - *Problem:* Several unused imports and orphaned helpers remain across the codebase: `isValidAirlineCode` and `normalizeAirlineCode` in `DashboardClient.tsx`, `parseHistoryItineraries` in `corridorCalculator.ts`, unused `getNextMonthString()` and `getNextMonthResetDate()` in `date.ts`, unused `getEffectiveFlightLegs()` in `flightLegs.ts`, unused `resetApiUsage()` in `db/settings.ts`, and the unused `onClearLayovers` prop on `ConnectingLegsSection.tsx`.
  - *Proposed Solution:* Delete these unused imports, dead exported functions, and unreferenced component props, and fix the `"active devleopment"` typo in `README.md`.

### Release v1.0.14: Modal Shell Unification & `DESIGN_GUIDE.md` Strict Compliance
- **Migrate Remaining Settings, Email Queue & Onboarding Modals to `<ModalShell>`**
  - *Problem:* While core flight modals now use the shared portaled `ModalShell`, `EmailQueueModal`, `EmailQueueEditModal`, `ImapAccountModal`, `DataSourceLogsModal`, `ScheduledTasksModal`, `CreateApiKeyModal`, `DisableAuthModal`, `CurrencyWarningModal`, and `PastFlightsRetentionCard`'s confirmation dialog still duplicate legacy `SettingsModalPortal` + `!mt-0` backdrop markup, and `OnboardingModal` renders inline without a `document.body` portal.
  - *Proposed Solution:* Migrate all remaining Tier 1, Tier 2, and Tier 3 modals (including `OnboardingModal`) onto `src/components/common/ModalShell.tsx` with proper `z-50` / `z-[60]` nested layering, retiring `SettingsModalPortal.tsx` and all `!mt-0` CSS overrides.
- **Mobile `44px` Touch-Target Floor Across Remaining Modal & Card Controls**
  - *Problem:* Several controls still fall below the `44px` mobile (`< 640px`) minimum height defined in `DESIGN_GUIDE.md` Section 6: `RouteSection.tsx` uses `h-10` (`40px`) on Departure Date, Origin, and Destination inputs; `AlertThresholdsCard.tsx` and `PricingAndAlertsSection.tsx` use `min-h-[30px]` / `min-h-[32px]` on `$`/`%` unit toggle buttons; `TrackingModeSelector.tsx` and `ConvertFlightModal.tsx` use `min-h-[36px]` on Cash/Points toggles and currency selects; and `AirlineTagInput.tsx` uses `min-h-[42px]` with micro remove buttons.
  - *Proposed Solution:* Standardize these inputs, segmented toggles, and selects to `min-h-[44px] sm:min-h-[38px]` (or `min-h-[44px] sm:min-h-[32px]` for compact segmented pills) so every interactive control meets the `44px` mobile touch-target floor without inflating desktop density.
- **Canonical Color Tokens & Single-Line Import Formatting**
  - *Problem:* Eight form/modal files still use `placeholder-zinc-500`, `AuthStatusCard.tsx` uses `bg-zinc-900`, `RawPayloadViewer.tsx` uses raw hex `bg-[#0a0a0c]`, and roughly two dozen TypeScript/React files still use vertically stacked multi-line `import { ... }` blocks (plus a mid-file import in `SystemTimezoneCard.tsx`) instead of `DESIGN_GUIDE.md` Section 7's single-line import convention.
  - *Proposed Solution:* Replace remaining `zinc-*` and `#0a0a0c` classes with canonical `placeholder-slate-500` and `bg-gunmetal-*` tokens (tightening `DESIGN_GUIDE.md` Section 2.2 to `placeholder-slate-500`), and collapse remaining multi-line named imports to single-line statements at the top of each module.

### Release v1.0.15: In-App Workflow Guide (`/guide`) & Help / FAQ Center (`/help`)
- **In-App Workflow & Feature Guide (`/guide`)**
  - *Problem:* First-time and returning self-hosted users have no high-level, visual reference inside the app explaining how FlightSentry's end-to-end workflow connects together once they close the onboarding modal.
  - *Proposed Solution:* Add an authenticated `/guide` page styled per `DESIGN_GUIDE.md` covering FlightSentry's core workflows at a high level: (1) Watching Routes vs. Specific Flights & Multi-Leg Layovers, (2) 1-Click Convert to Booked & Post-Purchase Rebooking Credits, (3) Multi-Source Quota Pooling (`OpenFareScraper` + Metered APIs & Routing Strategies), (4) Smart Proximity Scheduling, and (5) IMAP Email Scanner, `.eml` Import & the Review Queue—with prominent deep links out to the external documentation site for step-by-step provider/Docker setup tutorials.
- **In-App FAQ, Intricacies & Troubleshooting Center (`/help`)**
  - *Problem:* FlightSentry has deliberate domain behaviors and browser/API constraints that can confuse users if undocumented in-app—such as why Points/Miles flights are manual-only, why zero-quota route lookup isn't 100% exhaustive, how co-locations expand, and why Passkeys require HTTPS or `localhost`.
  - *Proposed Solution:* Add an authenticated `/help` page featuring instant keyword filtering and categorized collapsible accordions covering all key intricacies and troubleshooting topics:
    - *Tracking & Pricing:* Points/Miles manual mode & taxes/fees, Manual Mode vs. Paused state, Standard vs. Basic Economy filtering, and why switching display currencies does not FX-convert historical check numbers.
    - *Airports, Routes & Auto-Detection:* How zero-quota HexDB/ADSBDB route lookup works (and why seasonal/new flight numbers or *"Potential Route Mismatch"* notices can be safely overridden manually), IATA Metro codes (`WAS`, `NYC`) vs. Regional Clusters (`LAX+`, `DFW+`), and single-airport rules vs. *Also Monitor Route Alternatives*.
    - *Data Sources & Quotas:* How `OpenFareScraper` `429`/`503` cooldowns fail over without tripping the global 4–8h circuit breaker, monthly reset days vs. one-time credit pools, and manual quota adjustments.
    - *Email Scanner & Security:* Why IMAP `UIDNEXT` skips historical mail, in-memory-only parsing privacy, the 6-field completeness + recognized airline/OTA sender gates, why WebAuthn Passkeys reject raw LAN IPs (`http://192.168.x.x`), when to enable `TRUST_PROXY=true`, and scoped `/api/v1/*` keys.
- **Navigation, Footer & External Docs Linking**
  - *Problem:* Users need intuitive, uncluttered entry points to `/guide`, `/help`, `/api-docs`, and the external documentation site from both desktop and mobile viewports without crowding the primary `Navbar`.
  - *Proposed Solution:* Add clean navigation entry points in the `Navbar` / `Footer` (and contextual "Learn more" links from Onboarding, Settings, and `/api-docs`) connecting `/guide` and `/help` to each other and to the external FlightSentry & OpenFareScraper documentation site via a centralized docs URL constant.

### Release v1.0.16: Single-Container Production Packaging, Non-Root Hardening & Graceful Shutdown
- **Single-Container Consolidation & Compiled Worker Entrypoint**
  - *Problem:* `docker-compose.yml` currently requires running two separate containers (`flightsentry_web` and `flightsentry_worker`) sharing a volume, and `"worker": "tsx src/services/background.ts"` relies on `tsx` from `devDependencies` at runtime.
  - *Proposed Solution:* Bundle/compile `src/services/background.ts` into a standalone production JS bundle during the Docker build stage (removing runtime dependence on `tsx` and `devDependencies`), and add a lightweight supervisor entrypoint script (`docker-entrypoint.sh`) baked into `Dockerfile` (`ENTRYPOINT` / `CMD`) that launches both Next.js standalone server (`HOSTNAME=0.0.0.0`, respecting dynamic `PORT`) and the background worker inside a single container—with automatic worker restart on unexpected exit—so `docker run`, Unraid, Portainer, and Compose work out of the box.
- **Graceful Shutdown & SQLite WAL Integrity**
  - *Problem:* Stopping or restarting the container abruptly terminates `background.ts` mid-iteration without stopping `node-cron` / `setInterval` timers, releasing active check/scan leases, or checkpointing SQLite's Write-Ahead Log (`-wal` / `-shm`).
  - *Proposed Solution:* Trap `SIGTERM` and `SIGINT` in both the container entrypoint and `src/services/background.ts` (as well as Next.js shutdown hooks) to halt the worker loop after the current step, clear scheduled intervals/crons, run `PRAGMA wal_checkpoint(TRUNCATE)`, and close the `better-sqlite3` connection cleanly.
- **Unauthenticated Healthcheck & Multi-Stage Non-Root Docker Image**
  - *Problem:* The current single-stage `Dockerfile` ships `python3`, `make`, `g++`, `sqlite-dev`, full `node_modules` (`devDependencies`), and source files in the final image, runs processes as `root` (UID `0`), and has no container `HEALTHCHECK`.
  - *Proposed Solution:* Add a lightweight unauthenticated `GET /api/health` endpoint (verifying SQLite read readiness and returning `{ status: "ok", version }` without leaking sensitive telemetry) wired to a `Dockerfile` `HEALTHCHECK`. Refactor `Dockerfile` into a multi-stage `node:20-alpine` build (`deps` → `builder` → minimal `runner` with `tzdata` and `su-exec`), bake `ENV NODE_ENV=production` and `ENV PORT=4000` directly into the runtime image, initialize `/app/data` ownership on startup, and drop privileges to the non-root `node` user.
- **Environment Variable Hygiene & Single-Service `docker-compose.yml`**
  - *Problem:* Having `NODE_ENV=production` inside `.env` interferes with local `npm run dev` workflows, `.dockerignore` copies placeholder `data/.gitkeep` behavior inconsistently if mounted, and `.env.example` does not yet document all production overrides.
  - *Proposed Solution:* Move `NODE_ENV=production` strictly into `Dockerfile` (removing it from `.env` and `.env.example`), exclude `data/` and `config/` contents cleanly in `.dockerignore` while ensuring `dataDir.ts` / entrypoint creates `/app/data` with writable permissions on first boot, simplify `docker-compose.yml` to a clean single-service definition (`thebronway/flightsentry:latest`, port `4000:4000`, `./data:/app/data`), and document all optional overrides in `.env.example` (`TZ`, `PORT`, `DATA_DIR`, `DATABASE_PATH`, `TRUST_PROXY`, `API_RATE_LIMIT_PER_MIN`, `ENCRYPTION_SECRET`, `AUTH_SESSION_SECRET`, `AUTH_USERNAME`, `AUTH_PASSWORD`, and commented-out dev-only `ENABLE_API_TESTER`).

### Release v1.0.17: Multi-Architecture CI/CD & Core Regression Test Suite
- **Automated Multi-Architecture Docker Hub Publishing (`linux/amd64` & `linux/arm64`)**
  - *Problem:* FlightSentry does not yet have an automated release pipeline building and verifying native `better-sqlite3` Alpine bindings across both `x86_64` homelab servers and `ARM64` hardware (Raspberry Pi, Apple Silicon, Oracle/AWS Graviton).
  - *Proposed Solution:* Add a GitHub Actions release workflow (`.github/workflows/docker-publish.yml`) triggered on `v*.*.*` tags (and manual `workflow_dispatch`) using `docker/setup-qemu-action`, `docker/setup-buildx-action`, and `docker/build-push-action` with GitHub Actions layer caching to build and push multi-arch manifests (`linux/amd64`, `linux/arm64`) to `thebronway/flightsentry` (`:<version>` and `:latest`), alongside a smoke-test job that boots the built container and verifies `GET /api/health` returns HTTP `200`.
- **Automated Core Unit & Regression Test Suite**
  - *Problem:* `package.json` currently has zero automated tests, leaving high-complexity deterministic logic—such as 3-tier Email Scanner extraction, price alert threshold math, timezone-aware cadence scheduling, SSRF host filtering, and Zod validation—vulnerable to silent regressions on future edits.
  - *Proposed Solution:* Add a fast, zero-external-network test suite (`vitest` or Node's built-in `node:test` runner via `npm test`) and wire it as a required check in CI before Docker images publish, covering:
    - *Email Scanner Parsers:* Schema.org JSON-LD/Microdata, `.ics`, and DOM-segmented heuristic parsing (including 6-field completeness gates, PNR stopword rejection, points/taxes extraction, and rebook/schedule-change correlation).
    - *Pricing, Quotas & Scheduling:* `evaluatePrice` drop/surge threshold resolution, `calculateNextCheck` proximity windows and timezone/DST anchoring, `calculateNextResetDate` month-end clamping, and `itineraryMatcher` multi-leg/route filtering.
    - *Security & Validation:* `ssrfValidation` loopback/cloud-metadata IPv4/IPv6 blocking, `googleFlightsUrl` `tfs`/`tfu` encoding, `crypto` round-trip AES-256-GCM encryption/masking, and flight/settings Zod schemas.

### Release v1.0.18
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

### Release v1.0.19
- Remediations

### Release v1.0.20: Field Test Remediations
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