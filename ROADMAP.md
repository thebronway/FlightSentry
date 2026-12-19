# FlightSentry Roadmap

*Last updated: 2026-12-18*  
*Current Version: v1.1.10*

## Overview
This document tracks planned security hardening, stability fixes, component deduplication, architectural refactoring, database cleanup, and production release milestones for FlightSentry.

## Release Roadmap

### Release v1.1.11: Price & Alert Accuracy
- **Missed Price-Drop Alerts**
  - *Problem:* When a data source cannot apply one of a watched flight's filters, the drop alert is blocked, even if the starting price had the same limitation. The alert check supports comparing the two, but is never given the starting price's filters.
  - *Proposed Solution:*
    1. Pass the starting check's unapplied filters to the alert check. Alert when both prices share the same limitation, and keep blocking when only the new price has it.
- **Wrong Starting Price After Pinning a Date**
  - *Problem:* Pinning a flexible-date watch to one date updates the current price but keeps the old starting price, which may belong to a different, cheaper date.
  - *Proposed Solution:*
    1. Reset the starting price to the earliest recorded price for the pinned date, and keep the existing price history.
- **Passenger Count in the Email Queue**
  - *Problem:* For a booking that matches no tracked flight, the Email Queue previews the price for one passenger, but approving it divides the total by the default passenger setting. The two can differ, and there is no way to set the count.
  - *Proposed Solution:*
    1. Add a passenger count (`1–9`) to the Email Queue edit window, and use it for both the preview and the saved booking.
- **SerpAPI Requests**
  - *Problem:* SerpAPI only excludes Basic Economy on US domestic flights when the country is set to the US (`gl=us`), which is never sent. Basic fares may be counted as Standard without a warning. Canadian routes are treated as supported, and estimated Standard fares can show a checked-bag warning when no bag was requested.
  - *Proposed Solution:*
    1. Send `gl=us` with the exclusion on US domestic routes only, and flag all other Standard Economy searches as not filtered.
    2. Base the checked-bag warning on the bags the user asked for.
    3. Send the maximum layover (`layover_duration`), and test whether `deep_search` improves results enough to justify slower checks.
- **SearchApi Requests**
  - *Problem:* Excluded connecting airports and maximum duration are sent under names that are not in SearchApi's documentation, and the maximum layover is not sent. FlightSentry still filters the results afterward, but valid flights can be missing from them. The Basic Economy warning is also skipped on international flights when checked bags are requested.
  - *Proposed Solution:*
    1. Use the documented names: `excluded_connecting_airports`, `max_flight_duration` and `layover_duration_max` (at most 1,800 minutes).
    2. Send the API key in the `Authorization` header instead of the URL.
    3. Show the Basic Economy warning whenever the filter was not applied.
- **Round Trips on Different Airlines (SerpAPI & SearchApi)**
  - *Problem:* For a specific round trip, the first search filters by the outbound airline only, so trips returning on another airline can be missed. Route alternatives are also dropped after the return lookup.
  - *Proposed Solution:*
    1. Include both airlines in the first search, and keep the route alternatives when they are being monitored.

### Release v1.1.12: Main Data Source & Backups
- **Replace the Rotation Modes**
  - *Problem:* OpenFareScraper, SearchApi and SerpAPI are treated as equals, with rotation modes, priority arrows and a "Prioritize Scraper First" toggle. This is hard to understand, and the paid sources support fewer features.
  - *Proposed Solution:*
    1. Always use OpenFareScraper first. Use SearchApi and SerpAPI only when it is unreachable, paused, in cooldown or not set up.
    2. When both backups are enabled, use the one with the most credits left. If checked bags are required, prefer a backup that supports them.
    3. Remove the rotation modes, priority order and scraper-first toggle, including their saved settings and Public API fields. Migrate existing databases and backups.
    4. Update **Settings → Data Sources**, Onboarding, the dashboard quota ribbon, and the guide and FAQ to show one main source and its backups.

### Release v1.1.13: Notification Choices & Update Alerts
- **Choose Alerts per Channel**
  - *Problem:* Every enabled channel (Discord, Slack, webhook and email) receives every notification.
  - *Proposed Solution:*
    1. Add toggles to each channel for **Price & Rebook Alerts**, **Email Queue**, **Backup Source in Use** and **App Updates**. Include them in backups.
- **Backup Source Alerts**
  - *Problem:* Nothing tells the user when checks start using limited backup credits.
  - *Proposed Solution:*
    1. Send one alert when checks switch to a backup, with the reason, the backup in use and its remaining credits. Alert again only if credits run low, with an optional message when the main source recovers.
- **Update Alerts With Two Levels**
  - *Problem:* Users only learn about updates by opening the app, and cannot choose to hear about critical security updates alone.
  - *Proposed Solution:*
    1. Add two separately selectable levels, **Critical Security Updates** and **Regular Updates**, and notify once per release.
- **Security Update Banner**
  - *Problem:* Announcement banners can already target older versions, but a security warning can be dismissed.
  - *Proposed Solution:*
    1. Add a security level to `.github/announcements.json`, shown as a red banner that stays until the app is updated. It must not block use of the app.

### Release v1.1.14: Round Trips With a Different Return Airport
- **Return to or From a Nearby Airport (for example `LHR → FLR`, then `FLR → LCY`)**
  - *Problem:* Airlines sell round trips that return to another airport in the same area, but FlightSentry cannot track them as a specific flight, and the Email Scanner does not pair the two directions.
  - *Proposed Solution:*
    1. Add optional return airports to flights and Email Queue items, limited to airports in the same area. Include the database migration, backups and Public API.
    2. Add a **Different Return Airport** option to the add, edit and convert forms.
    3. Teach the Email Scanner to pair both directions when the airports are in the same area.
    4. Use the return-airport support added in OpenFareScraper v0.7.8, which must be released first.

### Release v1.1.15: Fetch Flight Times
- **Fill In Times for Manual and Points Flights**
  - *Problem:* Manual and points flights skip price checks, so their times stay blank unless they came from an email or were typed in.
  - *Proposed Solution:*
    1. Add a **Fetch Flight Times** button to the flight form and price history. It looks the flight up once and fills in departure and arrival times, overnight arrivals and connecting airports, including for codeshares.
    2. Use the main data source, or a backup with a note about the credits it will use.
    3. Never change the saved price, add price history or turn on recurring checks.

### Release v1.1.16: Opt-In Flighty & Travel Itinerary Email Forwarding
- **Dual-Mode SMTP Forwarding of Raw Airline Confirmations to Flighty**
  - *Problem:* Services like Flighty import flights by receiving the original airline confirmation email from a sender address verified in the user's Flighty account, while Gmail blocks automatic forwarding filters to shared intake addresses (such as `track@my.flightyapp.com`) that cannot click destination-inbox verification links. Meanwhile, IMAP alone cannot transmit outbound mail, custom-domain relays (like AWS SES) fail DMARC checks if spoofing personal `@gmail.com` or `@icloud.com` addresses, and exporting a separate calendar feed would create duplicate calendar events alongside Flighty's own calendar sync.
  - *Proposed Solution:*
    1. Add opt-in travel-itinerary email forwarding under Email Scanner settings with an editable recipient address defaulting to `track@my.flightyapp.com` and two selectable outbound SMTP transport modes: **Reuse Global Notification SMTP** (for AWS SES or custom-domain senders, displaying the configured `From` address with a reminder to verify that address once inside Flighty) and **Use Matching Mailbox SMTP** (reusing the IMAP account's username and encrypted password with provider SMTP presets for Gmail, iCloud, Fastmail, and Outlook, plus custom host/port overrides, for native SPF/DKIM/DMARC alignment).
    2. Support two forwarding triggers without storing raw personal emails at rest in the database: **Forward on Queue Approval** *(Default — stores only IMAP message UID/folder metadata on the staged queue item, re-fetches that single raw MIME message over IMAP upon approval, and includes an upload-time forwarding checkbox for manual email file uploads)* and **Automatic on High-Confidence Scan** *(Opt-In — relays recognized bookings and schedule changes in memory during the IMAP scan)*, preserving the original airline HTML/MIME payload for downstream parsing.

### Release v1.1.17: Deterministic One-Way vs. Round-Trip Split-Ticket Intelligence
- **Linked One-Way & Round-Trip Fare Comparison Without an AI Backend**
  - *Problem:* Depending on the route and carrier mix, booking two separate one-way tickets can be cheaper than a single round-trip (common on domestic and mixed-carrier routes), while international round-trip fares are often substantially cheaper than two one-way fares combined. Users currently have to create duplicate watches manually, remember the extra API credit/scrape cost, and calculate `Outbound + Return` versus `Round-Trip` totals in their head.
  - *Proposed Solution:*
    1. Add an opt-in **"Also track as 2 separate One-Ways"** toggle when creating a watched Round-Trip flight, and a non-intrusive, dismissible **"Also track as a combined Round-Trip?"** prompt when creating a watched One-Way flight whose route (including metropolitan and regional co-location sister airports), cabin class, passenger count, and chronological travel dates (within a reasonable trip window such as 60 days) pair with an existing watched One-Way in the reverse direction—displaying a clear search-quota/credit impact note before enabling.
    2. When one or both linked One-Way route watches use a flexible multi-date window (`±1` to `±3` days), anchor the paired Round-Trip comparison watch to the exact anchor departure dates and display an inline helper note explaining that the Round-Trip benchmarks the exact anchor dates while the One-Way watches scan the surrounding flex window.
    3. Link paired watches under a shared comparison group to render a live savings verdict badge on each card (comparing the combined `Outbound + Return` one-way total against the `Round-Trip` fare) and prompt to pause or archive the unbooked counterpart watch(es) in one click when converting the winning strategy to `Booked`.

### Release v1.1.18: Optional AI / LLM Integration & Tier 4 Email Extraction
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

### Release v1.1.19: Code Review & Dependabot
*Each review item is its own phase. The result is a clear, concise plan for the fixes in v1.1.20, with no fixes made during the review.*
- Look for hacks
- Look for non-stable components
- Look for monolithic files / lack of folder organization
- Look for security issues
- Look for things that do not follow best practices
- Look for missing/deprecated/no longer used imports
- Look for duplicate components that should be reused instead
- Look for inconsistent theming or elements
- Look to clean up database alters, since no one has an old database
- **Dependabot:** add `.github/dependabot.yml` with monthly, grouped `npm`, `docker` and `github-actions` updates, as OpenFareScraper already has.

### Release v1.1.20: Code Review Fixes
- Fix the findings from v1.1.19, split over more releases if needed.

### Release v1.1.21: Next.js 16, React 19 & Zod 4
- **Upgrade the Core Frameworks**
  - *Problem:* The remaining 3 `npm audit` advisories (`next`, bundled `postcss`, and `zod`) require major-version upgrades.
  - *Proposed Solution:*
    1. Upgrade `zod` (`3.x` → `4.x`) and update the schemas in `src/utils/validation/*` and `src/utils/authValidation.ts`.
    2. Upgrade `next` (`14.x` → `16.x`) with `react` and `react-dom` (`18.x` → `19.x`), and migrate `cookies()`, `headers()`, `params` and `searchParams` calls to async.
    3. Recheck direct links for the React errors fixed in v1.1.10.

### Release v1.1.22: Remaining Major Upgrades
- Upgrade `tailwindcss` 4, `better-sqlite3` 12, `imapflow` 2, `lucide-react` 1 and `typescript` 7, one at a time with tests after each.

### Release v1.1.23: Field Testing & Fixes
- Run FlightSentry and OpenFareScraper together for several days, alongside OpenFareScraper v0.9.X, and fix what comes up.

### Release v1.2.0: Public Release & Documentation Site Launch
- README finalize (logos, organization, link to website, concise overview)
- Guide and FAQ and Onboard splah audit/update - simpilfy when needed
- Final Pre-Launch Security Audit
- GitHub & Docker Hub Release
- Site Launch
  - User Guide, Quickstart Guide, and API Documentation
  - Sections and layout for both **FlightSentry** and **OpenFareScraper** (including API documentation)
  - Follow `DESIGN_GUIDE.md` (additional marketing/documentation elements permitted)
  - Capture updated product screenshots (no public demo or hosted version at launch)

### Future Plans
- Points path via chromium?