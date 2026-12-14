# FlightSentry Roadmap
*Last updated: 2026-12-14*  
*Current Version: v1.0.36*

## Overview
This document tracks planned security hardening, stability fixes, component deduplication, architectural refactoring, database cleanup, and production release milestones for FlightSentry.

## Release Roadmap

### Release v1.1.0: OpenFareScraper `v0.7.0` API Readiness, Dual-Engine Telemetry, Codeshares & Degraded Filter Handling
- **Strict `v1` Contract Alignment & Dual-Engine Health / Pacing Telemetry**
  - *Problem:* OpenFareScraper `v0.6.x` transitioned from a single-engine Google Flights scraper to a dual-engine Google Flights + KAYAK worker with independent per-engine rate limits, circuit breakers, pacing jitter, and normalized response contracts, and starting in `v0.7.0` all backward-compatible legacy fields and endpoints will be removed. Relying on legacy fields or single-engine health checks risks breaking self-hosted scraping on `v0.7.0` upgrades, prematurely blocking requests when one engine is in cooldown while failback is healthy, or timing out during multi-navigation scrapes.
  - *Proposed Solution:*
    1. Update the self-hosted scraper integration to use the canonical `v1` request and response contract exclusively, removing reliance on deprecated legacy fields and raising recommended version compatibility thresholds to `v0.6.7+`.
    2. Adopt dual-engine health, routing-mode, failback, and per-engine quota/cooldown telemetry across pre-flight checks, balanced-usage routing, Settings health panels, the Dashboard Quota Ribbon, and Public REST API status reporting so scraping proceeds whenever at least one eligible engine is ready.
    3. Scale HTTP and client progress-tracking timeouts dynamically based on reported engine pacing and navigation counts so multi-navigation and failback requests complete cleanly.
- **Codeshare Flight Matching & Seller Provenance**
  - *Problem:* Dual-engine and KAYAK searches deduplicate identical physical aircraft marketed under multiple partner flight numbers into a single lowest-priced listing, which can cause a specific flight-number watch booked under a partner codeshare to report a false `SoldOut` if matching only inspects the primary operating carrier code. Users also lack visibility into whether a returned fare was priced directly by an airline or through an online travel agency.
  - *Proposed Solution:*
    1. Extend flight-number and segment matching to evaluate deduplicated alternate codeshare flight Designators alongside primary operating flight numbers, and preserve codeshare and seller provenance (`airline` vs. `OTA`) in stored check metadata for display in price history and competitor breakdowns.
- **Unapplied / Degraded Filter Warnings & False Price-Drop Alert Suppression**
  - *Problem:* Upstream engines cannot always enforce every requested filter—for example, KAYAK has no native Basic Economy exclusion toggle, Google Flights lacks bag controls on certain international carriers, and SerpAPI does not support checked-bag filtering. When a check returns an unfiltered fare against a previously filtered baseline, the apparent price drop is an artifact of missing restrictions rather than a real discount, causing misleading history data and false price-drop alerts.
  - *Proposed Solution:*
    1. Capture machine-readable degraded-filter telemetry from the self-hosted scraper and synthesize equivalent degraded-filter flags on metered API adapters whenever a requested filter cannot be natively enforced.
    2. Surface an immediate warning toast after interactive checks or flight creation when filters degrade, render dedicated multi-line warning badges with explanatory hover tooltips on affected flight cards, modal headers, and recorded check rows, and automatically suppress automated price-drop notifications when a degraded check is compared against a clean filtered baseline.
- **Per-Provider Capabilities & Limitations Disclosures in Settings**
  - *Problem:* Because OpenFareScraper, SearchApi.io, and SerpAPI differ in checked-bag support, anti-bot pacing latency, and multi-credit consumption for round-trips and flexible dates, users configuring provider priority have no in-app visibility into each source's trade-offs.
  - *Proposed Solution:*
    1. Add a collapsible **Capabilities & Limitations** disclosure footer with summary warning pills to each data source card in Settings (and Onboarding) outlining supported filters, baggage gaps, anti-bot pacing delays, and multi-credit query behaviors in a clean multi-line layout.

### Release v1.1.1: Multi-Passenger Seat Buckets (`1–9`), Baggage Filters & International Standard-Fare Estimation
- **Multi-Passenger Seat Bucket & Baggage-Inclusive Pricing Across Providers**
  - *Problem:* Airlines allocate discounted fare classes in limited seat buckets and unbundle carry-on and checked bag fees across carriers. Querying `1` passenger with `0` bags returns fares that are often unbookable for couples, families, or travelers carrying luggage—and because Google-based metered APIs return group total prices for multiple adults while OpenFareScraper normalizes fares strictly per person, rotating across providers without unit normalization causes dramatic `2x–9x` price swings.
  - *Proposed Solution:*
    1. Add configurable adult passenger count (`1–9`, defaulting to `1`), per-person carry-on bags (`0–1`), and per-person checked bags (`0–2`) across flight creation/editing, global search preference defaults, validation, portable backups, Google Flights deep links, and the Public REST API.
    2. Normalize all provider adapters to a uniform per-person primary fare alongside group total price calculations, and apply smart capability-aware routing that prioritizes checked-bag-capable providers when checked bags are requested—only falling back to providers lacking checked-bag parameters as a last resort with degraded-filter flagging.
    3. Present traveler and baggage context using a multi-line layout: group inputs into a dedicated **Travelers & Baggage** form card, render non-default passenger/baggage chips on their own secondary attribute line on cards and headers (hidden when at `1 Adult` and `0 Bags`), and stack a muted per-person + group-total sub-line beneath the hero price when tracking more than one passenger.
- **International Standard-Fare Estimation (`+1 Checked Bag` Proxy When Basic Exclusion Is Unavailable)**
  - *Problem:* Native `"Exclude Basic Economy"` filtering works reliably on US and Canadian routes via Google Flights, but international routes and KAYAK failback searches lack a native Basic Economy exclusion toggle—returning bare unbundled "Light / Basic" fares even when the user selected `Standard` fare tier.
  - *Proposed Solution:*
    1. Add an **Estimate Standard Fare with 1 Checked Bag When Filter Unavailable** preference (enabled by default in global Search Preferences and inherited per flight whenever Cabin is Economy and Fare Tier is Standard) that automatically requests `1` checked bag as a best-estimate proxy for Standard / Main Cabin pricing when native Basic Economy exclusion cannot be applied.
    2. Automatically disable and supersede this estimation setting whenever the user explicitly selects `1` or `2` checked bags (displaying clear helper text so bags are never double-counted), and display a dedicated `Est. Standard (+1 Bag)` indicator badge on cards and history checks whenever the proxy is active.

### Release v1.1.2: Net Base Fare Benchmark ("Price Paid Minus Extras")
- **Base Airfare vs. Optional Seat & Ancillary Add-On Separation on Booked Flights**
  - *Problem:* Travelers frequently pay extra at checkout for optional ancillaries such as extra-legroom seats, advance seat assignments, priority boarding, or fare bundles. Because automated flight search providers only return standard base airfare without seat or add-on upgrades, storing the full receipt total as the active price-drop benchmark inflates the comparison baseline—triggering premature drop alerts when live base fares have not actually fallen below the base airfare originally paid.
  - *Proposed Solution:*
    1. Add an optional **Non-Fare Extras Included** deduction alongside total amount paid across booked flight creation, watch-to-booked conversion, rebook logging, Email Scanner review queue editing, backups, and the Public REST API, deriving the active tracked base-fare benchmark (`Total Paid − Extras`, normalized cleanly with multi-passenger counts).
    2. Present purchase math in a multi-line **Booking & Purchase Details** layout featuring a live computed summary bar (`Total Receipt − Extras = Tracked Base Fare Benchmark`), evaluate all automated rebooking drop thresholds and deltas strictly against net base airfare, and display a muted total-paid breakdown on a separate secondary line across flight cards, condensed table cells, and price history views whenever extras are recorded.

### Release v1.1.3: Exact Round-Trip Itinerary & Paired Return-Leg Fare Tracking
- **Combined Outbound + Return Pricing for International & Legacy Carrier Trips**
  - *Problem:* While domestic one-way tickets typically price independently, international itineraries and legacy full-service carriers frequently enforce round-trip minimum-stay rules and fare combinability discounts—making two separate one-way watches significantly more expensive than a single combined round-trip reservation.
  - *Proposed Solution:*
    1. Add a **One-Way** vs. **Round-Trip** trip type segmented selector across flight creation, conversion, database storage, backups, post-return-date archiving, Google Flights deep links, and the Public REST API, supporting both round-trip route watches and specific outbound + return flight itineraries (including multi-leg connecting return chains and return codeshares).
    2. Execute paired single-call round-trip scrapes on the self-hosted scraper and two-step outbound-token + return-leg queries on metered APIs when matching specific round-trip flights, accurately recording `2` metered quota credits whenever a two-request upstream lookup is performed.
    3. Extend Email Scanner correlation to pair outbound and return segments sharing a confirmation code into a cohesive round-trip booking, and render outbound (`OUT`) and return (`RET`) schedules on dedicated stacked lines across flight modals, dashboard cards, condensed rows, price history tables, and alert notifications without single-line crowding.

### Release v1.1.4: One-Way Flexible Multi-Date Window Tracking (`±1` to `±3` Days / Up to 7 Dates)
- **Multi-Date Departure Window Comparison, Quota-Safe Failover & Pacing Feedback**
  - *Problem:* Prospective travelers with flexible schedules currently must create up to 7 separate flight watches to compare nearby departure days—multiplying background check traffic and cluttering the dashboard. At the same time, multi-date scraping on Google Flights introduces `3–6s` of randomized anti-bot pacing jitter between dates (lengthening interactive searches), while running a 7-date sweep on metered APIs would consume up to `7` credits in a single check.
  - *Proposed Solution:*
    1. Add configurable departure date flexibility (`Exact Date`, `±1 Day`, `±2 Days`, `±3 Days` — up to 7 calendar dates) for one-way route watches across flight creation/editing, database storage, backups, and the Public REST API.
    2. Query the full date window in a single self-hosted scraper request while defaulting metered API failovers to check only the primary anchor date (`1` credit) unless the user explicitly enables an opt-in multi-credit flex setting in Data Sources settings, and enrich the live search progress popup with clear sub-status copy explaining per-date anti-bot pacing delays during multi-date runs.
    3. Format multi-date UI across dedicated lines and comparative views: show the monitored date span plus an emerald-highlighted winning departure date line on flight cards and condensed rows, and add a **Departure Date Pill Bar** above the Price History chart defaulting to an **All Dates (Compare)** daily-floor trend chart with a Date Comparison Matrix and 1-click **Pin This Date** action—while clicking any individual date pill scopes the chart, carrier breakdown, and check logs to that specific departure day.
    
### Release v1.1.X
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

### Release v1.1.X
- Remediations

### Release v1.1.X: Field Test Remediations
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

### Release v1.2.X: Optional AI / LLM Integration & Tier 4 Email Extraction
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

### Release v1.2.X: Automated Dependency Update Checks (Dependabot)
- **Scheduled Dependency, Docker & GitHub Actions Update PRs**
  - *Problem:* Manually running `npm outdated` and tracking base-image or GitHub Actions version updates is easy to defer during active feature development.
  - *Proposed Solution:*
    1. Add `.github/dependabot.yml` configured on a monthly schedule for `npm`, `docker`, and `github-actions` ecosystems with grouped minor/patch updates to minimize PR noise.

### Release v1.3.X: Major Framework & Dependency Upgrades (Next.js 16, React 19, Zod 4)
- **Resolve Remaining Major-Version Advisories & Modernize Core Dependencies**
  - *Problem:* The remaining 3 `npm audit` advisories (`next`, bundled `postcss`, and `zod`) require breaking major-version migrations, alongside other major upgrades (`react` 19, `tailwindcss` 4, `better-sqlite3` 12, `imapflow` 2, `lucide-react` 1, and `typescript` 7).
  - *Proposed Solution:*
    1. Upgrade `zod` (`3.x` → `4.x`) and update schemas in `src/utils/validation/*` and `src/utils/authValidation.ts`.
    2. Upgrade `next` (`14.x` → `16.x`, clearing `next` and bundled `postcss` advisories) alongside `react` / `react-dom` (`18.x` → `19.x`) and migrate App Router `cookies()`, `headers()`, `params`, and `searchParams` calls to async.
    3. Evaluate and upgrade remaining major dependencies (`tailwindcss` 4, `better-sqlite3` 12, `imapflow` 2, `lucide-react` 1, `typescript` 7) in isolated, tested steps.

### Notes and Future Plans

### Notes
- AI acknowlegment update

### Future Plans
- Grab flight times for manual flights option
- Points path via chromium?