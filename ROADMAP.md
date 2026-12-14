# FlightSentry Roadmap
*Last updated: 2026-12-14*  
*Current Version: v1.1.1*

## Overview
This document tracks planned security hardening, stability fixes, component deduplication, architectural refactoring, database cleanup, and production release milestones for FlightSentry.

## Release Roadmap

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

### Release v1.2.X: Auto-forward to flighty?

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