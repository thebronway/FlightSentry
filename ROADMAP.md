# FlightSentry Roadmap

*Last updated: 2026-12-01*  
*Current Version: v1.0.11*

## Overview
This document tracks planned security hardening, stability fixes, component deduplication, architectural refactoring, database cleanup, and production release milestones for FlightSentry.

## Release Roadmap

### Release v1.0.12: Production Prep
- **Feature-Focused Onboarding Splash Page**
  - *Problem:* The current onboarding welcome screen focuses too heavily on listing the settings tabs users are about to configure rather than explaining what FlightSentry actually does and how the core workflow operates.
  - *Proposed Solution:* Redesign the onboarding splash page to walk new users through FlightSentry's core value and lifecycle—tracking routes or specific flights, converting watched flights to booked, catching post-purchase rebooking savings, and importing confirmations via email. Keep the setup preview brief, simply noting that the following steps will walk through key settings (data sources, scheduling, alerts, and optional integrations) to get the most out of the app.
- **Zero-Quota Data Source Connection & API Key Testing**
  - *Problem:* Users currently have no way to verify that their SerpAPI or SearchApi.io API keys are valid without running a live flight search and burning a query credit. Additionally, the OpenFareScraper "Test & Refresh" button inside the onboarding modal does not respond when clicked.
  - *Proposed Solution:* Add a zero-quota "Test" action to SerpAPI and SearchApi.io in both **Settings → Data Sources** and the **Onboarding** wizard, modeled after the existing notification webhook test flow—providing a dedicated inline Test button with immediate pass/fail status feedback on the card using each provider's free account-info endpoint (without consuming search quota). Fix the OpenFareScraper "Test & Refresh" action in the onboarding modal so all three providers share a consistent, reliable connection-testing experience during initial setup and in Settings. And for onbaording, use the same vetify and add like email.
- **Eliminate API Key Masking Flicker**
  - *Problem:* When entering or editing API keys in Onboarding and **Settings → Data Sources**, the input immediately swaps the entered key for a fixed-length placeholder of masked dots on save/blur, causing a jarring visual length flicker.
  - *Proposed Solution:* Stabilize the API key input state so that saved keys display a consistent masked indicator without visibly jumping between the real key length and placeholder dots during typing, saving, or re-rendering.
- **Require Starting Points Rate for Manual / Points Watched Flights**
  - *Problem:* When creating a watched flight in Points / Miles mode, the "Baseline / Starting Points Rate" field is currently optional, allowing flights to be created with a `0 pts` baseline and no usable benchmark for tracking price changes.
  - *Proposed Solution:* Make the "Baseline / Starting Points Rate" field required when watching a points/miles flight—matching the existing requirement for manual cash watches—so every tracked points flight starts with a valid benchmark.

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
  - *Proposed Solution:* Delete these unused imports, dead exported functions, and unreferenced component props, and fix the `"active devleopment"` typo in `README.md` along with the duplicate `v1.0.12` heading in `ROADMAP.md`.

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

### Release v1.0.16: Production Prep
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

### Release v1.0.17: Multi-Architecture Docker Builds & Core Regression Tests
- **Automated Multi-Arch CI/CD (`linux/amd64` & `linux/arm64`)**
  - Add a GitHub Actions workflow using `docker/setup-qemu-action`, `docker/setup-buildx-action`, and `docker/build-push-action` to build and push multi-architecture images (`linux/amd64`, `linux/arm64`) to Docker Hub (`thebronway/flightsentry`) on version tags.
  - Validate native `better-sqlite3` compilation and startup health checks on ARM64 (Raspberry Pi / ARM servers).
- **Automated Core Unit Test Suite**
  - Add lightweight unit tests (`node:test` or `vitest`) covering deterministic high-risk logic: 3-tier Email Scanner parsing, `evaluatePrice` threshold math, `calculateNextCheck` timezone scheduling, `googleFlightsUrl` encoding, and Zod validation schemas.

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