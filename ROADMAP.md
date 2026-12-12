# FlightSentry Roadmap

*Last updated: 2026-12-12*  
*Current Version: v1.0.35*

## Overview
This document tracks planned security hardening, stability fixes, component deduplication, architectural refactoring, database cleanup, and production release milestones for FlightSentry.

## Release Roadmap

### Release v1.0.36: Automated Zero-Downtime SQLite Schema Migration & Rollback Snapshots
- **Shadow-Database Rebuild & Atomic Swap Engine (Preserving Greenfield `schema.ts`)**
  - *Problem:* FlightSentry intentionally maintains a single greenfield `src/db/schema.ts` (`CREATE TABLE IF NOT EXISTS`) rather than accumulating fragile startup `ALTER TABLE` scripts or numbered SQL migration chains. However, when a future release adds or removes columns, tightens `CHECK` constraints, or updates foreign keys/indexes, existing users pulling the updated Docker image over a mounted `/app/data/flightsentry.db` volume do not receive structural changes on existing tables—requiring manual JSON backup exports, database deletion, and re-imports (which also do not carry over `auth_config`, `auth_passkeys`, `auth_sessions`, `api_keys`, or `email_queue` state). Additionally, standard SQLite `ALTER TABLE` cannot modify `CHECK` constraints or column nullability in place, and concurrent startup between the Next.js `web` server and `dist/worker.cjs` background process risks race conditions if both attempt to mutate the schema simultaneously.
  - *Proposed Solution:*
    1. **Deterministic Structural Drift Detection:** On database initialization, build an ephemeral `:memory:` reference database from `src/db/schema.ts` and compare normalized table, column (`PRAGMA table_info`), index, and `CREATE TABLE` definitions (`sqlite_master`) against the on-disk `flightsentry.db` so any added/removed columns or updated `CHECK` constraints are detected automatically without relying solely on manual version counters.
    2. **Cross-Process Exclusive Migration Lock (`web` vs. `worker`):** Coordinate startup between `server.js` and `dist/worker.cjs` using an exclusive OS file/lock guard (`/app/data/.db_migration.lock`) so only one process executes the migration while the sibling process waits cleanly before opening `flightsentry.db` or starting background polling loops.
    3. **Pre-Migration Safety Snapshot & Bounded Retention:** Whenever a schema diff is detected, automatically generate a consistent binary backup of the existing database via `VACUUM INTO` at `/app/data/backups/flightsentry-pre-v<appVersion>-<timestamp>.db` (`0600` permissions), pruning older auto-snapshots beyond a bounded retention cap (e.g., most recent 5 snapshots) and surfacing saved auto-snapshots for 1-click download under **Settings → Backup & Data**.
    4. **Shadow-DB Column-Intersection Copy (Zero Secret Decryption, 100% Table Fidelity):** Initialize a fresh `/app/data/flightsentry.migrating.db` using `schema.ts`, `ATTACH` the existing database read-only, and copy rows across all domain and security tables (`settings`, `flights`, `price_history`, `imap_accounts`, `email_queue`, `email_seen_messages`, `email_scan_logs`, `release_sync_state`, `auth_config`, `auth_sessions`, `auth_passkeys`, `api_keys`, `api_request_logs`, `datasource_logs`) in dependency order inside a single transaction—preserving primary/foreign keys, active login sessions, passkeys, API key hashes, and raw `v1:...` AES-256-GCM ciphertexts untouched while applying `schema.ts` `DEFAULT` values to new columns, dropping retired columns, and running declarative row normalizers for new `CHECK` invariants.
    5. **Integrity Verification, Atomic Swap & Fail-Safe Recovery:** Execute `PRAGMA foreign_key_check` and `PRAGMA integrity_check` on `flightsentry.migrating.db`, checkpoint and close the old WAL/SHM handles (`PRAGMA wal_checkpoint(TRUNCATE)`), and atomically `fs.renameSync` the verified database into place. If verification fails for any reason, discard `.migrating.db`, leave the user's original `flightsentry.db` untouched, pause background worker jobs, and surface a clear recovery notice in `SystemBanners` (authenticated when login is enabled).

### Release v1.0.X
- After adding a flight, should the history modal open? Make it a setting?

### Release v1.0.X
- Last row on condensed tooltip hidden
- Exepcted Reponse on API documentation?
- Edit Modal Save and Search and Save Only
- Export contain version number
- React flashes on slow connections (plane wifi)

### Release v1.0.X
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

### Release v1.0.X
- Remediations

### Release v1.0.X: Field Test Remediations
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

### Release v1.1.X:
- Grab flight times for manual flights option
- Points path via chromium?
- +1 -1 day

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

### Release v1.1.X: Automated Dependency Update Checks (Dependabot)
- **Scheduled Dependency, Docker & GitHub Actions Update PRs**
  - *Problem:* Manually running `npm outdated` and tracking base-image or GitHub Actions version updates is easy to defer during active feature development.
  - *Proposed Solution:*
    1. Add `.github/dependabot.yml` configured on a monthly schedule for `npm`, `docker`, and `github-actions` ecosystems with grouped minor/patch updates to minimize PR noise.

### Release v1.2.X: Major Framework & Dependency Upgrades (Next.js 16, React 19, Zod 4)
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
- 