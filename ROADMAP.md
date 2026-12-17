# FlightSentry Roadmap

*Last updated: 2026-12-16*  
*Current Version: v1.1.6*

## Overview
This document tracks planned security hardening, stability fixes, component deduplication, architectural refactoring, database cleanup, and production release milestones for FlightSentry.

## Release Roadmap

### Release v1.1.7: Email Scanner Multi-Leg Connecting Merging, Partner Award Detection & Queue Approval Resilience
- **Coalesce Multi-Leg Connecting Flights Into a Single Queued Booking & Isolate Per-Segment Airports**
  - *Problem:* Confirmation emails for connecting itineraries (such as `DCA → JFK` connecting to `JFK → LHR` on the same PNR) are split into separate one-way Email Review Queue items per flight segment, with payment details attached only to the first segment and subsequent legs flagged as missing a price. In addition, when an airline confirmation displays an overall origin-to-destination banner at the top while formatting individual leg stops with city names or wider table layouts, document-level airport fallback stamps the overall trip endpoints (`DCA → LHR`) onto every individual feeder leg instead of resolving the connecting hub (`JFK`).
  - *Proposed Solution:*
    1. Tighten per-segment airport extraction in the heuristic email parser so individual flight-number blocks resolve their own local departure and arrival airports (including city-and-code table layouts and zero-quota flight-schedule route hints when a single leg's intermediate hub is ambiguous) before falling back to document-level endpoints.
    2. Add ordered connecting-leg storage (`outbound` and `return` leg arrays) to staged Email Review Queue items, the queue card preview, and the queue edit modal so connecting itineraries are represented and editable as a single multi-leg trip rather than separate one-way cards.
    3. Add a connecting-segment coalescer ahead of round-trip PNR pairing that chains sequential segments sharing a PNR into one multi-leg slice whenever a segment's arrival airport matches the next segment's departure airport within a realistic layover window (including overnight connections), preserving single-item pricing and converting cleanly into a multi-leg tracked flight on approval.
- **Partner & Rebranded Loyalty Award Detection (Points + Cash Taxes/Fees Separation)**
  - *Problem:* Airline award confirmation emails—particularly partner redemptions and rebranded loyalty programs such as Alaska Atmos Rewards—often display the redeemed points balance separately from the credit-card receipt block for taxes and partner booking fees (e.g., `$25.60`), causing the payment extractor to miss the points total and misclassify the cash taxes/fees charge as a `$26` cash airfare.
  - *Proposed Solution:*
    1. Expand award-redemption pattern matching across structured and heuristic email parsers to recognize rebranded loyalty labels (including Atmos Rewards points, partner award fee lines, and separated miles/points summary tables) across the full itinerary and receipt sections.
    2. When award indicators or points balances are present alongside a dollar charge labeled as taxes, government fees, or partner booking fees, classify the booking as a points redemption with separate cash taxes/fees—and if the email omits the exact points quantity while clearly indicating an award ticket, leave the points amount blank (`Price Required`) with the cash taxes pre-filled rather than misclassifying the tax charge as a cash ticket.
- **Non-Blocking Booked Queue Approvals & Safe HTML Error Handling Across Client Requests**
  - *Problem:* Approving a cash booking from the Email Review Queue runs a synchronous live provider scrape inside the approval HTTP request, which can take 30–90+ seconds on dual-engine or targeted follow-up scrapes and trigger reverse-proxy HTML timeout pages (`502` / `504`). When an HTML error page is returned, the frontend attempts to parse the body directly as JSON and surfaces a raw syntax error (`Unexpected token '<', "<!DOCTYPE "... is not valid JSON`).
  - *Proposed Solution:*
    1. Decouple Email Review Queue booking approval from blocking live fare scrapes so approving a confirmed booking persists the booked flight and purchase benchmark immediately and schedules the initial live market check asynchronously on the background queue (avoiding reverse-proxy timeouts during single or bulk approvals).
    2. Replace raw client-side JSON response parsing across Email Queue and dashboard mutation requests with a safe response reader that inspects `Content-Type` and translates HTML proxy/gateway error pages into clear, human-readable HTTP status messages.
  - Also how do we handle partner vs flying airline PNR? need to discuss first.

### Release v1.1.8: Round-Trip History Tables, Paired Slice Persistence & Conversion Support
- **Complete Round-Trip Return-Flight Details Across History Tables & Chart Tooltips**
  - *Problem:* On round-trip watches and bookings, the Carrier Breakdown matrix, Recorded Price Check rows, and interactive chart hover tooltips display only outbound flight numbers, outbound times, and outbound airports—omitting return dates, return carriers and flight numbers, return departure and arrival times (with overnight day offsets), return physical airports, return stops and layovers, and per-person versus group total pricing. Specific flight-number checks without route-alternative monitoring also omit itinerary metadata from price history (discarding paired return-slice details), and carrier/stop diversity deduplication keys only inspect the outbound slice, dropping distinct return options that share the same outbound flight and fare.
  - *Proposed Solution:*
    1. Include return-slice identity, route, and departure time in itinerary deduplication keys, and persist the matched paired itinerary in price-check history metadata even on specific flight-number checks.
    2. Extend carrier breakdown data structures and render stacked outbound and return (`OUT` / `RET`) flight numbers, dates, schedules (`+1`), stop/layover details, codeshares, and pricing across desktop and mobile Carrier Breakdown views, Recorded Price Check rows and expanded itinerary lists, and chart hover tooltips.
- **Round-Trip Convert-to-Booked & Return-Slice Search Preference Filtering**
  - *Problem:* Converting a round-trip route watch to a booked flight or a specific flight watch currently provides no return-leg inputs—leaving return carrier and return flight number unset, which breaks subsequent two-step round-trip checks and edits. In addition, post-search preference filtering only evaluates stops, layovers, redeyes, and carrier inclusions/exclusions on the outbound slice.
  - *Proposed Solution:*
    1. Add return-flight candidate pre-filling, return nonstop and connecting-leg inputs, and server-side validation to the flight conversion workflow and Public API whenever converting a round-trip route watch.
    2. Enforce maximum stops, redeye exclusion, maximum layover duration, excluded connecting hubs, and included/excluded airline rules across both outbound and return slices on round-trip queries.

### Release v1.1.9: Upstream Data-Source API Contract Hardening & Dev Tester Round-Trip Parity
- **Align Third-Party & Self-Hosted Provider Requests Strictly With Upstream API Specifications**
  - *Problem:* Auditing provider integrations against official upstream documentation uncovered several request-contract mismatches: (1) SearchApi.io requests use legacy parameter names for excluded connecting hubs and maximum flight duration (instead of the documented names and 1,800-minute ceiling), omit maximum layover duration and US country localization, pass the API key in the query string instead of an authorization header, and miss Basic Economy filter-degradation flags on international Standard Economy searches when explicit checked bags are requested; (2) SerpAPI requests omit US country localization when excluding Basic Economy (which is only supported on US domestic routes), omit layover-duration and deep-search parameters, and evaluate checked-bag degradation against the `+1` Standard-fare bag proxy rather than the user's explicit checked-bag count; (3) two-step round-trip specific-flight lookups on both third-party APIs omit the return carrier from the initial airline filter on mixed-carrier trips and drop route alternatives during the second-step token lookup; and (4) expanding a 25-carrier alliance such as Star Alliance can exceed OpenFareScraper's 20-airline request array limit with an HTTP 400 error, round-trip failback timeouts undercount browser navigations, and the minimum enforced OpenFareScraper version remains below the `v0.6.6+` `v1` schema threshold.
  - *Proposed Solution:*
    1. Update SearchApi.io requests to authenticate via bearer header, send documented connecting-hub, layover, US localization, and 1,800-minute-clamped duration parameters, and flag Basic Economy degradation accurately on international Standard Economy queries with explicit checked bags.
    2. Update SerpAPI requests to scope Basic Economy exclusion with US localization strictly to US domestic routes (flagging non-US Standard Economy routes as degraded), evaluate checked-bag degradation strictly against explicit user-requested checked bags, and pass layover-duration and deep-search parameters.
    3. Include both outbound and return carriers in step-one airline filters for mixed-carrier round-trips on metered providers, and retain competing route alternatives when dual-tracking is enabled.
    4. Cap OpenFareScraper included/excluded airline request arrays at 20 carriers (delegating wider alliance filtering to post-scrape matching), scale dynamic HTTP timeouts accurately for round-trip and failback navigation counts, surface upstream scraper update availability in Data Sources settings, and raise the compiled minimum OpenFareScraper version floor to `v0.6.6+`.
- **Dev API Provider Tester Round-Trip Return-Flight Inputs**
  - *Problem:* The developer API comparison workspace supports round-trip dates and verification links, but does not expose return carrier and return flight-number inputs in its query form when testing specific round-trip flights across providers.
  - *Proposed Solution:*
    1. Add return carrier and return flight-number controls to the developer provider test form whenever Round-Trip mode is selected, and thread those fields into synthetic test queries and parity comparisons.

### Release v1.1.10: Degraded-Baseline Alert Parity, Flex-Pinning Benchmarks & Email Queue Passenger Scaling
- **Apples-to-Apples Degraded-Baseline Price-Drop Alerts & Flex-Date Pinning Benchmarks**
  - *Problem:* Price-drop evaluation compares a check's degraded-filter warnings against an empty baseline list rather than the initial baseline check's own degraded filters, permanently suppressing automated drop alerts on watched routes where every check shares the same limitation (such as KAYAK or international Standard Economy without bag estimation). In addition, pinning a flexible multi-date route watch down to a single exact date updates the current fare for that date without realigning the initial baseline benchmark if the old baseline came from a cheaper discarded date.
  - *Proposed Solution:*
    1. Look up the initial baseline check's degraded-filter state during price evaluation and pass it into alert threshold checks so automated price-drop alerts fire normally whenever baseline and current checks share the same filter state, while still suppressing false drops caused by newly degraded failovers.
    2. Realign the watched flight's baseline benchmark to the pinned date's earliest or active recorded fare (with user-transparent history preservation) when pinning a flexible multi-date watch to an exact departure date.
- **Email Review Queue Multi-Passenger Count Selector & Per-Person Benchmark Parity**
  - *Problem:* Unmatched booking confirmations in the Email Review Queue preview fares assuming a single traveler, whereas approving the item divides the receipt total by the global default passenger setting without giving the user an explicit passenger count selector during review.
  - *Proposed Solution:*
    1. Add an explicit adult passenger count field (`1–9`, defaulting to the matched flight's passenger count or the instance default) across staged Email Queue items, the queue edit modal, live net base-fare previews, and booking application so previewed and saved per-person benchmarks match.

### Release v1.1.11: Co-Terminal Open-Jaw Round-Trips (`LHR → FLR` / `FLR → LCY`)
- **Co-Terminal Round-Trip Flight Tracking & Email Scanner PNR Pairing**
  - *Problem:* Airlines frequently sell round-trip tickets that depart from one metropolitan airport and return to a sister co-terminal in the same metro area (for example, outbound `LHR → FLR` and return `FLR → LCY`), but specific-flight validation currently rejects multi-airport codes unless route-alternative monitoring is enabled, the flight form has no optional return-airport override, and Email Scanner round-trip PNR pairing fails to pair outbound and inbound legs when two distinct sister airports in the same metropolitan cluster are used.
  - *Proposed Solution:*
    1. Add optional return-origin and return-destination fields to tracked flights and staged Email Queue items (with automated database migration, co-location validation requiring sister airports within the same metro/regional cluster or explicit pair, portable backup support, and Public API serialization).
    2. Add an optional **Different Return Co-Terminal Airport** disclosure to flight creation, editing, and conversion forms that expands upstream round-trip airport pools automatically while matching exact directional airports on the outbound and return slices.
    3. Teach co-location matching and Email Scanner PNR pairing to recognize sister airports within the same metropolitan or regional cluster so co-terminal confirmation emails pair into a single round-trip booking automatically.
    4. Coordinate cross-repository support in OpenFareScraper for asymmetric return-slice airport filtering on unpinned route watches.

### Release v1.1.12: Primary Fare Engine Architecture, Credit-Aware Backup Failover & Per-Channel Notification Routing
- **Primary Fare Engine + Credit-Aware Backup Data Sources (Retiring Legacy Rotation Modes)**
  - *Problem:* The Data Sources settings page and query router still treat self-hosted OpenFareScraper and third-party Google Flights wrappers (SearchApi.io and SerpAPI) as interchangeable peers using legacy rotation modes (`Round-Robin`, `Balanced Usage`, `Exhaust Quota`), manual priority-order arrows, and a "Prioritize Scraper First" toggle. In practice, rotating routine checks onto third-party APIs degrades international fare coverage, checked-bag parity, codeshare matching, seller provenance, and single-request flexible date windows—while cluttering the UI and leaving no clean architectural slot for a future hosted first-party scraper service.
  - *Proposed Solution:*
    1. Re-architect Data Sources into a two-tier hierarchy: a **Primary Fare Engine** slot (self-hosted OpenFareScraper today, structured around a canonical primary-scraper contract so a future hosted first-party scraper service can plug into the same slot) and an optional **Backup Failover Sources** section (SearchApi.io and SerpAPI) invoked only when the Primary Engine is unreachable, paused, or in cooldown (or when a new user evaluates FlightSentry before configuring a Primary Engine).
    2. Remove the three legacy rotation strategies, round-robin pointer settings, scraper-first toggle, and manual priority-order controls; when failover occurs and multiple backup sources are enabled, automatically select the enabled backup source with the **highest remaining available credits** (preferring checked-bag-capable backups first whenever checked-bag filtering is required and credits remain).
    3. Redesign **Settings → Data Sources**, Onboarding, and the Dashboard **Quota Ribbon** to highlight Primary Engine readiness on the left and a quiet **Standby Backups** credit summary (or active failover indicator) on the right.
- **Per-Channel Notification Subscriptions & State-Transition Backup Failover Alerts**
  - *Problem:* Every enabled notification channel (Discord, Slack, Generic Webhook, SMTP Email) currently receives every notification type with no way to route operational alerts separately from fare drops, and users have no visibility when their Primary Fare Engine silently fails over to limited backup API credits. Conversely, sending an alert on every individual backup query during an overnight scraper outage would flood users with repetitive notifications.
  - *Proposed Solution:*
    1. Add per-channel notification category toggles to each configured channel (**Price & Rebook Alerts**, **Email Review Queue**, **Backup Source Failover**, and **App & Security Updates**) with sensible defaults and portable backup/migration support.
    2. Implement state-transition failover alerting with cooldown suppression: dispatch a single alert when checks transition from the Primary Engine onto a backup data source (reporting the primary failure reason, backup source selected, and remaining backup credits), suppress repeat pings during an active cooldown window unless backup credits cross a low-quota threshold, and send an optional recovery summary once the Primary Engine resumes serving checks.

### Release v1.1.13: Tiered Update & Security Advisories, Remote OpenFareScraper Version Policy & Update Alerts
- **Remote GitHub Release Manifest, Security Update Banners & Update Notifications**
  - *Problem:* FlightSentry currently detects updates solely by parsing version headings from the remote changelog, providing no way to distinguish routine feature releases from recommended scraper-compatibility updates or critical security advisories—nor can marking only the latest release as a security update protect instances still running an older vulnerable version after a subsequent minor patch ships. Users also only discover updates if they open the web UI rather than receiving an alert on their preferred ops channel.
  - *Proposed Solution:*
    1. Publish and sync a schema-validated static release manifest from GitHub every 24 hours (preserving silent offline fallback) supporting three update severity tiers: **Standard** (`emerald` banner, dismissible for 24 hours or per version), **Recommended** (`amber` banner, snoozable temporarily for important compatibility fixes), and **Security** (non-dismissible `rose` red banner driven by affected version ranges so any instance on or below a vulnerable version sees the advisory until upgraded past the fixed release, without disabling local app operation).
    2. Dispatch a one-time notification per release (or active security advisory) to any notification channel subscribed to **App & Security Updates**.
- **Dynamic Remote OpenFareScraper Version Policy Without Retroactive Breakage**
  - *Problem:* Minimum and recommended OpenFareScraper version numbers are hardcoded inside FlightSentry's compiled source code, requiring a full FlightSentry release just to nudge users toward a newer OpenFareScraper build. However, blindly enforcing a single remote minimum scraper version from GitHub would retroactively block older, otherwise working FlightSentry + OpenFareScraper pairs when newer FlightSentry releases introduce new API requirements.
  - *Proposed Solution:*
    1. Include OpenFareScraper version policy fields in the GitHub release manifest—using compiled constants as the air-gapped/offline fallback—while cleanly separating **Recommended OpenFareScraper Version** (global non-blocking `amber` update prompt), **API Contract Minimum Version** (scoped to the API contract required by the running FlightSentry build so older compatible pairs are never retroactively broken), and **Security Minimum Version** (reserved strictly for genuine scraper security advisories).

### Release v1.1.14: One-Time Schedule & Metadata Enrichment for Manual and Points Flights
- **On-Demand Flight Times, Overnight Offsets & Codeshare Schedule Lookup Without Polling Fares**
  - *Problem:* Manual Mode and Points & Miles flights bypass automated fare checks, and free zero-quota callsign route databases only resolve airport pairs rather than future seasonal timetables—leaving takeoff times, landing times, and overnight (`+1`) arrival indicators blank unless the booking came from an email import or the user types every timestamp manually.
  - *Proposed Solution:*
    1. Add a one-time **Fetch Flight Times & Details** enrichment action that runs a targeted flight-number (or multi-leg / round-trip) lookup against the active Primary Fare Engine—or an enabled backup data source with a clear credit-usage indicator when no self-hosted scraper is configured—to extract scheduled outbound and return departure times, arrival times, overnight arrival day offsets, and physical leg endpoints (including partner codeshare matches common on award bookings).
    2. Keep enrichment strictly isolated from pricing and scheduling: populate the flight's schedule metadata and record a diagnostic entry in Data Source Logs without modifying the user's saved points/manual price, changing currency, inserting cash fare rows into price-check history, or enabling recurring background polling.
    3. Surface **Fetch Flight Times** directly inside the Flight Modal's schedule section when creating or editing Manual and Points flights (with an optional auto-fetch-on-save toggle when times are left blank) as well as a 1-click action in Price History for existing Manual and Points flights missing schedule times.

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

### Release v1.1.X: Field Test Remediations
- Remediations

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

### Release v1.2.1: Opt-In Flighty & Travel Itinerary Email Forwarding
- **Dual-Mode SMTP Forwarding of Raw Airline Confirmations to Flighty**
  - *Problem:* Services like Flighty import flights by receiving the original airline confirmation email from a sender address verified in the user's Flighty account, while Gmail blocks automatic forwarding filters to shared intake addresses (such as `track@my.flightyapp.com`) that cannot click destination-inbox verification links. Meanwhile, IMAP alone cannot transmit outbound mail, custom-domain relays (like AWS SES) fail DMARC checks if spoofing personal `@gmail.com` or `@icloud.com` addresses, and exporting a separate calendar feed would create duplicate calendar events alongside Flighty's own calendar sync.
  - *Proposed Solution:*
    1. Add opt-in travel-itinerary email forwarding under Email Scanner settings with an editable recipient address defaulting to `track@my.flightyapp.com` and two selectable outbound SMTP transport modes: **Reuse Global Notification SMTP** (for AWS SES or custom-domain senders, displaying the configured `From` address with a reminder to verify that address once inside Flighty) and **Use Matching Mailbox SMTP** (reusing the IMAP account's username and encrypted password with provider SMTP presets for Gmail, iCloud, Fastmail, and Outlook, plus custom host/port overrides, for native SPF/DKIM/DMARC alignment).
    2. Support two forwarding triggers without storing raw personal emails at rest in the database: **Forward on Queue Approval** *(Default — stores only IMAP message UID/folder metadata on the staged queue item, re-fetches that single raw MIME message over IMAP upon approval, and includes an upload-time forwarding checkbox for manual email file uploads)* and **Automatic on High-Confidence Scan** *(Opt-In — relays recognized bookings and schedule changes in memory during the IMAP scan)*, preserving the original airline HTML/MIME payload for downstream parsing.

### Release v1.2.2: Deterministic One-Way vs. Round-Trip Split-Ticket Intelligence
- **Linked One-Way & Round-Trip Fare Comparison Without an AI Backend**
  - *Problem:* Depending on the route and carrier mix, booking two separate one-way tickets can be cheaper than a single round-trip (common on domestic and mixed-carrier routes), while international round-trip fares are often substantially cheaper than two one-way fares combined. Users currently have to create duplicate watches manually, remember the extra API credit/scrape cost, and calculate `Outbound + Return` versus `Round-Trip` totals in their head.
  - *Proposed Solution:*
    1. Add an opt-in **"Also track as 2 separate One-Ways"** toggle when creating a watched Round-Trip flight, and a non-intrusive, dismissible **"Also track as a combined Round-Trip?"** prompt when creating a watched One-Way flight whose route (including metropolitan and regional co-location sister airports), cabin class, passenger count, and chronological travel dates (within a reasonable trip window such as 60 days) pair with an existing watched One-Way in the reverse direction—displaying a clear search-quota/credit impact note before enabling.
    2. When one or both linked One-Way route watches use a flexible multi-date window (`±1` to `±3` days), anchor the paired Round-Trip comparison watch to the exact anchor departure dates and display an inline helper note explaining that the Round-Trip benchmarks the exact anchor dates while the One-Way watches scan the surrounding flex window.
    3. Link paired watches under a shared comparison group to render a live savings verdict badge on each card (comparing the combined `Outbound + Return` one-way total against the `Round-Trip` fare) and prompt to pause or archive the unbooked counterpart watch(es) in one click when converting the winning strategy to `Booked`.

### Release v1.2.3: Automated Dependency Update Checks (Dependabot)
- **Scheduled Dependency, Docker & GitHub Actions Update PRs**
  - *Problem:* Manually running `npm outdated` and tracking base-image or GitHub Actions version updates is easy to defer during active feature development.
  - *Proposed Solution:*
    1. Add `.github/dependabot.yml` configured on a monthly schedule for `npm`, `docker`, and `github-actions` ecosystems with grouped minor/patch updates to minimize PR noise.

### Release v1.3.0: Major Framework & Dependency Upgrades (Next.js 16, React 19, Zod 4)
- **Resolve Remaining Major-Version Advisories & Modernize Core Dependencies**
  - *Problem:* The remaining 3 `npm audit` advisories (`next`, bundled `postcss`, and `zod`) require breaking major-version migrations, alongside other major upgrades (`react` 19, `tailwindcss` 4, `better-sqlite3` 12, `imapflow` 2, `lucide-react` 1, and `typescript` 7).
  - *Proposed Solution:*
    1. Upgrade `zod` (`3.x` → `4.x`) and update schemas in `src/utils/validation/*` and `src/utils/authValidation.ts`.
    2. Upgrade `next` (`14.x` → `16.x`, clearing `next` and bundled `postcss` advisories) alongside `react` / `react-dom` (`18.x` → `19.x`) and migrate App Router `cookies()`, `headers()`, `params`, and `searchParams` calls to async.
    3. Evaluate and upgrade remaining major dependencies (`tailwindcss` 4, `better-sqlite3` 12, `imapflow` 2, `lucide-react` 1, `typescript` 7) in isolated, tested steps.

### Release v1.4.X: Optional AI / LLM Integration & Tier 4 Email Extraction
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
- Points path via chromium?