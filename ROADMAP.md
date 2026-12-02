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

### Release v1.0.12: Production Prep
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

### Release v1.0.13: Multi-Architecture Docker Builds & Core Regression Tests
- **Automated Multi-Arch CI/CD (`linux/amd64` & `linux/arm64`)**
  - Add a GitHub Actions workflow using `docker/setup-qemu-action`, `docker/setup-buildx-action`, and `docker/build-push-action` to build and push multi-architecture images (`linux/amd64`, `linux/arm64`) to Docker Hub (`thebronway/flightsentry`) on version tags.
  - Validate native `better-sqlite3` compilation and startup health checks on ARM64 (Raspberry Pi / ARM servers).
- **Automated Core Unit Test Suite**
  - Add lightweight unit tests (`node:test` or `vitest`) covering deterministic high-risk logic: 3-tier Email Scanner parsing, `evaluatePrice` threshold math, `calculateNextCheck` timezone scheduling, `googleFlightsUrl` encoding, and Zod validation schemas.

### Release v1.0.14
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

### Release v1.0.15
- Remediations

### Release v1.0.16: Field Test Remediations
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