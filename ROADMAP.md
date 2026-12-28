# FlightSentry Roadmap

*Last updated: 2026-12-28*  
*Current Version: v1.1.17*

## Overview
This document tracks planned security hardening, stability fixes, component deduplication, architectural refactoring, database cleanup, and production release milestones for FlightSentry.

## Release Roadmap

### Release v1.1.18: Clearer Watch & Convert to Booked
*Phase 1 is planning only: review the current screens together, discuss the options and agree on the design before any code is written.*
- **Phase 1: Planning & Design Decisions**
  - *Problem:* Finding the right flight, then watching or booking it, is cluttered and confusing.
  - *Proposed Solution:*
    1. Walk through the current steps from price history and the flight card to **Watch Specific Flight** and **Convert to Booked**, and list what is confusing, repeated or missing.
    2. Compare layouts for finding a flight and for the convert window, on desktop and phone. Aim for less clutter and more useful detail.
    3. Decide what each flight must show, what can be hidden until needed, and whether watching and booking should stay in one window.
    4. Agree on the design and the remaining phases.
- **Make a Specific Flight Easy to Find**
  - *Problem:* The convert window offers only the three cheapest flights from the latest check. Any other flight has to be found in price history or typed in.
  - *Proposed Solution:*
    1. Let the user find any flight from the latest check, for example by airline, flight number, time or stops. The design is decided in phase 1.
- **Show the Whole Trip Before Watching or Booking**
  - *Problem:* For a trip with a layover, the lists in price history show only the first flight number, and the convert window shows only the first departure time. The user cannot be sure it is the right trip.
  - *Proposed Solution:*
    1. Show every flight number, the departure and arrival times of each flight, and the layover airport and length wherever a flight can be picked, and again before confirming.
- **Keep Every Flight of a Layover Trip**
  - *Problem:* Selecting **Watch** on a one-way trip with a layover opens the convert window as a nonstop with only the first flight. `buildPairedFlightFields` passes the connecting flights for round trips only.
  - *Proposed Solution:*
    1. Pass every flight to the convert window for one-way trips too, for both watching and booking, and add unit tests.
- **Generic Points Option**
  - *Problem:* **Convert to Booked** lists only the points programs set up in Settings. The add flight form and the Inbox also offer a generic **PTS (Points)** option.
  - *Proposed Solution:*
    1. Add the generic points option to **Convert to Booked**.

### Release v1.1.19: Notification Choices & Update Alerts
- **Refresh & Audit Current Notifications**
  - *Problem:* The current emails look dated, their layout is slightly off, and their behaviour has not been audited.
  - *Proposed Solution:*
    1. Audit what every notification sends, when it sends it, and that its links work.
    2. Refresh the design and fix the layout.
    3. Consider adding KAYAK deep links beside the Google Flights link.
- **Choose Alerts per Channel**
  - *Problem:* Every enabled channel (Discord, Slack, webhook and email) receives every notification.
  - *Proposed Solution:*
    1. Add toggles to each channel for **Price & Rebook Alerts**, **Inbox**, **Backup Source in Use**, **OpenFareScraper Problems** and **App Updates**. Include them in backups.
- **Backup Source Alerts**
  - *Problem:* Nothing tells the user when checks start using limited backup credits.
  - *Proposed Solution:*
    1. Send one alert when checks switch to a backup, with the reason, the backup in use and its remaining credits. Alert again only if credits run low, with an optional message when the main source recovers.
- **OpenFareScraper Problem Alerts**
  - *Problem:* Nothing tells the user when OpenFareScraper is unreachable or blocked, and FlightSentry only notices when a flight is due.
  - *Proposed Solution:*
    1. Check OpenFareScraper's health every few minutes, without running a search.
    2. Send one alert when it stays unreachable, or when every search engine it can use is blocked, with an optional message when it recovers. Show short cooldowns in the app only.
    3. If a backup source takes over for the same reason, send one combined alert instead of two.
- **Update Alerts With Two Levels**
  - *Problem:* Users only learn about updates by opening the app, and cannot choose to hear about critical security updates alone.
  - *Proposed Solution:*
    1. Add two separately selectable levels, **Critical Security Updates** and **Regular Updates**, and notify once per release.
- **Security Update Banner**
  - *Problem:* Announcement banners can already target older versions, but a security warning can be dismissed.
  - *Proposed Solution:*
    1. Add a security level to `.github/announcements.json`, shown as a red banner that stays until the app is updated. It must not block use of the app.

### Release v1.1.20: Round Trips With a Different Return Airport
- **Return to or From a Nearby Airport (for example `LHR → FLR`, then `FLR → LCY`)**
  - *Problem:* Airlines sell round trips that return to another airport in the same area, but FlightSentry cannot track them as a specific flight, and the Email Scanner does not pair the two directions.
  - *Proposed Solution:*
    1. Add optional return airports to flights and Inbox items, limited to airports in the same area. Include the database migration, backups and Public API.
    2. Add a **Different Return Airport** option to the add, edit and convert forms.
    3. Teach the Email Scanner to pair both directions when the airports are in the same area.
    4. Use the return-airport support added in OpenFareScraper v0.7.9, which must be released first.
- **Missing Price Warning**
  - *Problem:* When these trips are searched for any airline, KAYAK can leave out prices sold by the airline itself.
  - *Proposed Solution:*
    1. Show OpenFareScraper's warning with the results, and suggest searching for one airline by name. This needs OpenFareScraper v0.7.10.

### Release v1.1.21: Live Check Progress & Cancelling
*Needs OpenFareScraper v0.7.12, which must be released first.*
- **Show What a Check Is Doing**
  - *Problem:* FlightSentry sends a search to OpenFareScraper and hears nothing until it ends. It has to estimate one timeout for the whole job, between 90 seconds and 5 minutes.
  - *Proposed Solution:*
    1. Show each step on the flight while it is being checked, such as waiting in the queue, searching day 2 of 3, or waiting between searches.
    2. Time out when updates stop instead of estimating the whole job, with a generous overall limit. Keep the current timeout for older OpenFareScraper versions.
    3. Keep the days that finished if a later one fails, and mark the check as incomplete. Never show a missing day as sold out.
- **Cancel a Running Check**
  - *Problem:* A long check started by mistake cannot be stopped.
  - *Proposed Solution:*
    1. Add a **Cancel** button that tells OpenFareScraper to stop the search, and show when it has stopped.
    2. Do not count a cancelled check as a failure, retry it straight away or send it to a paid backup. The flight waits for its next normal check.

### Release v1.1.22: Live Check Cards, Retries & Search Times
*Needs OpenFareScraper v0.7.15, which must be released first. Builds on v1.1.21.*
- **Match OpenFareScraper's Search Toast**
  - *Problem:* OpenFareScraper v0.7.14 reworked its Live Test Scrape toast after testing, and FlightSentry's search progress popup should look and behave the same.
  - *Proposed Solution:*
    1. Show a separate card for each pause (pacing, between days, before a retry, before a return-flight search) with a timer icon and a bar that fills over exactly that pause, using the update's `waitMs`.
    2. Show a separate card for each search with a search icon and a bar that fills over the usual search time from `expectedStepMs`. If the search runs long, the bar slows near the end instead of stopping or pulsing. No spinner.
    3. Put the icon in a tile on the left, the status on one line and the dates on a quieter line below it, formatted like "Tue, Jan 19, 2027". Keep every card the same width.
    4. While a check runs, a red ✕ cancels it and the card says it is stopping after the current page. Once the check ends, a plain ✕ closes the card.
    5. Describe this card pattern in `DESIGN_GUIDE.md` so OpenFareScraper picks it up.
- **Show Retries and Partial Results**
  - *Problem:* OpenFareScraper now loads Google again when it will not show every flight, and reports when a search still ended with only Google's first results. FlightSentry shows neither.
  - *Proposed Solution:*
    1. Show the `stage` updates, such as "Google Flights did not load every flight · trying again in 8s" followed by "attempt 2", and the return-flight search on round trips.
    2. When `meta.warnings` contains `google_results_incomplete`, note it on the check, and do not mark a tracked flight as missing or sold out from that check alone.
- **Use OpenFareScraper's Search Times**
  - *Problem:* FlightSentry guesses how long a check will take.
  - *Proposed Solution:*
    1. Use `expectedMs`, `expectedStepMs` and `expectedWaitMs` from each check, and `typicalSearchMs` from OpenFareScraper's health check, for progress bars and for the time shown for queued and multi-day checks.
    2. Show the usual check time for each engine in **Settings → Data Sources**.
    3. Refresh the copy of OpenFareScraper's API spec, and raise the recommended OpenFareScraper version to v0.7.15.
- **Connections That Change Airports**
  - *Problem:* OpenFareScraper v0.7.15 returns trips where a connection changes airports, such as landing at LGA and leaving from EWR, and marks them with `airportChanges`. FlightSentry drops the legs of these trips when it saves them (`parseFlightLegs`), rejects them in its leg validation, and does not tell the user about the change.
  - *Proposed Solution:*
    1. Allow a leg to leave from a different airport than the previous leg landed at, in tracked flights, the add, edit and convert forms, the Inbox, backups and the Public API.
    2. Keep `airportChanges` with each check's itineraries, and show it on results, price history and tracked flights, for example **Change airports: LGA → EWR**.
    3. Add unit tests using a real LGA → EWR trip.

### Release v1.1.23: OpenFareScraper Connection Alerts
*Needs OpenFareScraper v0.7.13, which must be released first.*
- **Alert When OpenFareScraper Changes Connection**
  - *Problem:* OpenFareScraper will be able to switch to a backup proxy or relay, but it does not send notifications itself.
  - *Proposed Solution:*
    1. Read the connection status from OpenFareScraper's health check, and show the connection in use in **Settings → Data Sources**.
    2. Send one alert when it switches to a backup connection, and one when a proxy or relay goes offline, with an optional message when it recovers. Use the **OpenFareScraper Problems** choice added in v1.1.19.
    3. Treat every connection being blocked as the important alert, and combine it with any backup source alert.

### Release v1.1.24: Fetch Flight Times
- **Fill In Times for Manual and Points Flights**
  - *Problem:* Manual and points flights skip price checks, so their times stay blank unless they came from an email or were typed in.
  - *Proposed Solution:*
    1. Add a **Fetch Flight Times** button to the flight form and price history. It looks the flight up once and fills in departure and arrival times, overnight arrivals and connecting airports, including for codeshares.
    2. Use the main data source, or a backup with a note about the credits it will use.
    3. Never change the saved price, add price history or turn on recurring checks.

### Release v1.1.25: Opt-In Flighty & Travel Itinerary Email Forwarding
- **Dual-Mode SMTP Forwarding of Raw Airline Confirmations to Flighty**
  - *Problem:* Services like Flighty import flights by receiving the original airline confirmation email from a sender address verified in the user's Flighty account, while Gmail blocks automatic forwarding filters to shared intake addresses (such as `track@my.flightyapp.com`) that cannot click destination-inbox verification links. Meanwhile, IMAP alone cannot transmit outbound mail, custom-domain relays (like AWS SES) fail DMARC checks if spoofing personal `@gmail.com` or `@icloud.com` addresses, and exporting a separate calendar feed would create duplicate calendar events alongside Flighty's own calendar sync.
  - *Proposed Solution:*
    1. Add opt-in travel-itinerary email forwarding under Email Scanner settings with an editable recipient address defaulting to `track@my.flightyapp.com` and two selectable outbound SMTP transport modes: **Reuse Global Notification SMTP** (for AWS SES or custom-domain senders, displaying the configured `From` address with a reminder to verify that address once inside Flighty) and **Use Matching Mailbox SMTP** (reusing the IMAP account's username and encrypted password with provider SMTP presets for Gmail, iCloud, Fastmail, and Outlook, plus custom host/port overrides, for native SPF/DKIM/DMARC alignment).
    2. Support two forwarding triggers without storing raw personal emails at rest in the database: **Forward on Queue Approval** *(Default — stores only IMAP message UID/folder metadata on the staged queue item, re-fetches that single raw MIME message over IMAP upon approval, and includes an upload-time forwarding checkbox for manual email file uploads)* and **Automatic on High-Confidence Scan** *(Opt-In — relays recognized bookings and schedule changes in memory during the IMAP scan)*, preserving the original airline HTML/MIME payload for downstream parsing.

### Release v1.1.26: Deterministic One-Way vs. Round-Trip Split-Ticket Intelligence
- **Linked One-Way & Round-Trip Fare Comparison Without an AI Backend**
  - *Problem:* Depending on the route and carrier mix, booking two separate one-way tickets can be cheaper than a single round-trip (common on domestic and mixed-carrier routes), while international round-trip fares are often substantially cheaper than two one-way fares combined. Users currently have to create duplicate watches manually, remember the extra API credit/scrape cost, and calculate `Outbound + Return` versus `Round-Trip` totals in their head.
  - *Proposed Solution:*
    1. Add an opt-in **"Also track as 2 separate One-Ways"** toggle when creating a watched Round-Trip flight, and a non-intrusive, dismissible **"Also track as a combined Round-Trip?"** prompt when creating a watched One-Way flight whose route (including metropolitan and regional co-location sister airports), cabin class, passenger count, and chronological travel dates (within a reasonable trip window such as 60 days) pair with an existing watched One-Way in the reverse direction—displaying a clear search-quota/credit impact note before enabling.
    2. When one or both linked One-Way route watches use a flexible multi-date window (`±1` to `±3` days), anchor the paired Round-Trip comparison watch to the exact anchor departure dates and display an inline helper note explaining that the Round-Trip benchmarks the exact anchor dates while the One-Way watches scan the surrounding flex window.
    3. Link paired watches under a shared comparison group to render a live savings verdict badge on each card (comparing the combined `Outbound + Return` one-way total against the `Round-Trip` fare) and prompt to pause or archive the unbooked counterpart watch(es) in one click when converting the winning strategy to `Booked`.

### Release v1.1.27: Optional AI / LLM Integration & Tier 4 Email Extraction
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

### Release v1.1.28: Code Review & Dependabot
*Each review item is its own phase. The result is a clear, concise plan for the fixes in v1.1.29, with no fixes made during the review.*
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

### Release v1.1.29: Code Review Fixes
- Fix the findings from v1.1.28, split over more releases if needed.

### Release v1.1.30: Next.js 16, React 19 & Zod 4
- **Upgrade the Core Frameworks**
  - *Problem:* The remaining 3 `npm audit` advisories (`next`, bundled `postcss`, and `zod`) require major-version upgrades.
  - *Proposed Solution:*
    1. Upgrade `zod` (`3.x` → `4.x`) and update the schemas in `src/utils/validation/*` and `src/utils/authValidation.ts`.
    2. Upgrade `next` (`14.x` → `16.x`) with `react` and `react-dom` (`18.x` → `19.x`), and migrate `cookies()`, `headers()`, `params` and `searchParams` calls to async.
    3. Recheck direct links for the React errors fixed in v1.1.10.

### Release v1.1.31: Remaining Major Upgrades
- Upgrade `tailwindcss` 4, `better-sqlite3` 12, `imapflow` 2, `lucide-react` 1 and `typescript` 7, one at a time with tests after each.

### Release v1.1.32: Field Testing & Fixes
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