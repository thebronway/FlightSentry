# FlightSentry Roadmap

*Last updated: 2026-12-02*  
*Current Version: v1.0.16*

## Overview
This document tracks planned security hardening, stability fixes, component deduplication, architectural refactoring, database cleanup, and production release milestones for FlightSentry.

## Release Roadmap

### Release v1.0.17: Multi-Architecture CI/CD & Core Regression Test Suite
- **Automated Multi-Architecture Docker Hub Publishing (`linux/amd64` & `linux/arm64`)**
  - *Problem:* FlightSentry does not yet have an automated release pipeline building and verifying native `better-sqlite3` Alpine bindings across both `x86_64` homelab servers and `ARM64` hardware (Raspberry Pi, Apple Silicon, Oracle/AWS Graviton).
  - *Proposed Solution:* Add a GitHub Actions release workflow (`.github/workflows/docker-publish.yml`) triggered on `v*.*.*` tags (and manual `workflow_dispatch`) using `docker/setup-qemu-action`, `docker/setup-buildx-action`, and `docker/build-push-action` with GitHub Actions layer caching to build and push multi-arch manifests (`linux/amd64`, `linux/arm64`) to `thebronway/flightsentry` (`:<version>` and `:latest`), alongside a smoke-test job that boots the built container and verifies `GET /api/health` returns HTTP `200`.
- **Synchronize `docs/openapi.json` Generation Ahead of Version Tags**
  - *Problem:* `.github/workflows/export-openapi.yml` regenerates and commits `docs/openapi.json` on `main` *after* a push, leaving every `vX.Y.Z` Git tag one commit behind `main` with the previous release's version number (and any last-minute `/api/v1/*` schema changes) stale inside that tag's `docs/openapi.json` snapshot.
  - *Proposed Solution:* Wire `npm run openapi:export` into the version-bump lifecycle (`package.json` `"version"` script and release workflow) so `docs/openapi.json` is updated and staged *before* the release commit and Git tag are created—turning `export-openapi.yml` into a zero-diff no-op on tagged releases while keeping it active on `main` as a fallback safety net.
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