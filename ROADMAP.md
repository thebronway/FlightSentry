# FlightSentry Roadmap

*Last updated: 2026-12-08*  
*Current Version: v1.0.28*

## Overview
This document tracks planned security hardening, stability fixes, component deduplication, architectural refactoring, database cleanup, and production release milestones for FlightSentry.

## Release Roadmap

### Release v1.0.29: Unified Query-Driven Setup Wizard URL State (`?wizard=<step>`)
- **Consistent Client-Instant Wizard Routing Across Dashboard & Settings**
  - *Problem:* Launching the Guided Onboarding Wizard on first boot uses Next.js child path routes (`/dashboard/onboarding/[step]`) that trigger App Router navigations on every step change, whereas launching the same wizard from **Settings → General** holds step progress only in ephemeral React state with no URL bar reflection, refresh persistence, or browser Back/Forward support.
  - *Proposed Solution:*
    1. Standardize wizard URL state across both `/dashboard` and `/settings/[tab]` onto `?wizard=<step>` (defaulting bare `?wizard=1` or `?wizard=welcome` to `welcome`, validated via `isValidOnboardingStep()`).
    2. Extract a shared `useWizardUrlState` hook using `window.history.pushState` / `replaceState` and a `popstate` listener so step changes, browser Back/Forward navigation, and deep-linked refreshes work identically on both pages with zero Next.js RSC round-trips.
    3. Update first-run server redirect in `src/app/dashboard/page.tsx` (`onboardingCompleted === 0`) and legacy `/dashboard/onboarding` / `/dashboard/onboarding/[step]` routes to redirect cleanly to `/dashboard?wizard=<step>`, deriving `launchContext` (`'dashboard'` vs. `'settings'`) directly from the active pathname and stripping `?wizard` on close or completion.

### Release v1.0.30: Deterministic Dependency Installation (`npm ci`)
- **Lockfile-Enforced Reproducible Builds Across Docker & CI**
  - *Problem:* Installing dependencies via `npm install` in Docker builds and GitHub Actions workflows can resolve newer transitive minor/patch package versions than what was tested, risking unexpected build drift or subtle runtime discrepancies across multi-architecture images.
  - *Proposed Solution:*
    1. Require a committed, synchronized `package-lock.json` in version control and switch the `Dockerfile` build stage and GitHub Actions workflows from `npm install` to `npm ci`.
    2. Update local Docker helper scripts so dependency updates explicitly synchronize `package-lock.json` via the configured container runtime while standard test and build runs verify strict lockfile parity.

### Release v1.0.31: Pre-Launch Field Testing & Final Remediations
- **End-to-End Field Test Remediations**
  - *Problem:* Multi-day live homelab testing of the single-container Docker image across real airline emails, OpenFareScraper + metered API failovers, mobile viewports, and reverse-proxy/Passkey authentication typically surfaces minor edge cases before public release.
  - *Proposed Solution:* Reserved buffer release to resolve any issues discovered during live dogfooding of `v1.0.20`–`v1.0.22`.

### Release v1.0.32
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

### Release v1.0.33
- Remediations

### Release v1.0.34: Field Test Remediations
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

### Release v1.1.X: Passenger Count & Fare Bucket Tracking (`Adults > 1`)
- **Multi-Passenger Seat Bucket Pricing for Groups & Families**
  - *Problem:* Airlines allocate discounted fare classes in limited seat buckets. Querying a single adult seat (`1 passenger`) often returns a lower per-ticket fare than what is actually bookable when purchasing 2–9 tickets together on one reservation, leading to false price-drop alerts or inaccurate baselines for couples, families, and group trips.
  - *Proposed Solution:*
    1. Add a configurable passenger count (`adults`, defaulting to `1`) to tracked flights, global search defaults, validation schemas, backups, and the Public REST API.
    2. Pass the requested passenger count through all active search provider adapters (metered APIs and self-hosted scraper) and encode it into generated Google Flights deep links so live checks and manual verification reflect true multi-seat availability.
    3. Clarify total party price vs. per-passenger fare display across flight cards, condensed views, price history charts, rebook calculations, and alert notifications when tracking more than one traveler.

### Release v1.1.X: Round-Trip Itinerary & Return-Leg Fare Tracking
- **Combined Outbound + Return Pricing for International & Legacy Carrier Trips**
  - *Problem:* While domestic one-way fares typically price independently, international flights and legacy full-service carriers frequently apply round-trip minimum-stay rules and fare combinability discounts—making two separate one-way watches significantly more expensive than a single round-trip ticket.
  - *Proposed Solution:*
    1. Add a **One-Way** vs. **Round-Trip** trip type option across flight creation, conversion, database storage, backups, and the Public REST API, capturing return date and optional return-leg flight/schedule details alongside outbound parameters.
    2. Extend search provider adapters, two-step return-selection queries where required by upstream engines, itinerary matching, and Google Flights URL generation to evaluate combined round-trip fares accurately for both route watches and specific flight itineraries.
    3. Update dashboard cards, condensed rows, price history charts, alert templates, expiration logic (archiving after the return date), and Email Scanner correlation to display and manage round-trip bookings cohesively.

### Release v1.1.X: Optional AI / LLM Integration & Tier 4 Email Extraction
- **Global Self-Hosted & Cloud LLM Provider Configuration + Opt-In Email Scanner Tier 4**
  - *Problem:* While the 3-tier deterministic Email Scanner (`Schema.org` → `.ics` → DOM heuristics) is fast, private, and free, airline and OTA HTML layouts vary widely across global carriers and change without notice, causing unusual templates or foreign receipts to miss heuristic rules. Additionally, users have no central way to connect a self-hosted homelab LLM (Ollama, vLLM, llama.cpp, LM Studio) or cloud LLM API for optional intelligent extraction and assistive features.
  - *Proposed Solution:*
    1. Add a global **AI & LLM Integration** configuration section in Settings (and optional Onboarding step) supporting OpenAI-compatible Chat Completions endpoints (`llmEnabled`, `llmProviderType` [`self_hosted` | `cloud`], `llmBaseUrl`, AES-256-GCM encrypted `llmApiKey`, `llmModel`, and zero-quota connection test) guarded by `ssrfValidation.ts` and `pinnedFetch()` so LAN/Docker Ollama endpoints work natively while loopback and cloud-metadata SSRF targets remain blocked.
    2. Keep AI strictly opt-in per feature so raw data is never transmitted without explicit consent, adding an **Extraction Mode** selector under **Settings → Email Scanner** with clear terminology:
       - `Built-In Rule Parser Only` *(Default — zero external calls, deterministic in-memory rules)*
       - `AI Fallback When Rules Miss` *(Runs Tiers 1–3 first; invokes configured LLM only when a recognized travel email fails the 6-field completeness gate or returns low confidence)*
       - `AI Primary Extraction` *(Uses configured LLM as primary extractor for recognized travel emails, with deterministic rules as fallback)*
    3. Build a Tier 4 structured JSON extractor (`src/services/emailScanner/llmParser.ts`) that sends stripped, sanitized plain text (redacting unrelated headers/scripts and bounding token length) with strict JSON schema output, passes every returned field through `aviationValidator.ts` (`isValidIataAirport`, `isValidAirlineCode`, `isValidPnrCode`) and `eventCorrelator.ts`, tags items with `parserSource: 'llm'`, surfaces the LLM prompt/decision trace on `/email-test`, and stages all results in the human-in-the-loop **Email Review Queue**.
    4. Lay modular groundwork (`src/services/llm/`) so the same global LLM client can power future opt-in features such as natural-language flight quick-entry in **+ Add Flight** and concise route-floor deal summaries in price alerts.

### Notes and Future Plans

### Notes
- AI acknowlegment update

### Future Plans
- 