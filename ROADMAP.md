# FlightSentry Roadmap

*Last updated: 2026-12-12*  
*Current Version: v1.0.36*

## Overview
This document tracks planned security hardening, stability fixes, component deduplication, architectural refactoring, database cleanup, and production release milestones for FlightSentry.

## Release Roadmap

### Release v1.0.37
- After adding a flight, should the history modal open? Make it a setting whether to auto open or not? what should be the deafult? Lets talk through it first

### Release v1.1.X (multiple releases)

You're only goal today is not to code, it is to plan out releases for the beginning of v1.1.x. You need to plan out multiple logical releases and put them in the roadmap in the problem and proposed solution format. The problem should be very specific, but the proposed solution should should not be because the code changes over time with every release, so if you mention a file or something like a name of a function that could change between releases, so you have to be consider of that. Below is the open fair scraper integration cheat sheet for v0.6.x. It details a ton of new features in the API available, including number of people, carry-on bags, checked bags, date ranges, and more. And we need to integrate all of that into the app and make sure the other two data sources also support that, and if not, we can discuss. But these are the features that we will be supporting, and if those other data sources do not support it, we will address that then. So the app has to be updated to incorporate all those new features.

A few weather notes, when doing back-to-back searches for days, like say you want a range of days, for the history graph, we need to maybe do like every has multiple tabs for multiple days or something, and then it highlights the day with the lowest price. I don't know, or maybe put it all in one graph. We have to think through this logically. I really wanna think about UI and UX here. And then also when using OFS to do a multiple day search, it does a jitter between each search, so it won't tell you that, but you need to recognize that because it randomizes the time anywhere between 3 and 6 seconds between searches, so that anti-bot things aren't tripped. So in the toast we need to put something like that, like this search will take longer because blah, blah, blah

I also want to add a search preference for international avoid basic economy sort of thing. So right now, if basic economy is not available, it like just does any flight, especially internationally, but now it will fail back to kayak and it will add a checked bag to simulate a non-basic economy flight if that's the user's preference, and we need to put that as an option like, hey, this is I don't want to use the word experimental, but this is just our best guess at the non-basic economy price sort of thing, and this should be optional off, or maybe optional on, I don't know, I want your opinion

If a search does fail, like if it doesn't do the basic economy or can't get a bag, it will send that data through the API and I want that displayed to the user as a toast and on the history modal maybe. I don't know, need your thoughts there

Oh, and there's also round-trip fares now. There's a lot more things here now. So the first step is to plan out the releases and what will go in each release from a high level, and then we will discuss details on, like UI, and you'll give me options and I will pick and then you'll put those into the roadmap. So below is a bunch of stuff. For each release, I will provide the updated API spec. In addition to this cheat sheet below. The cheat sheet does not need to go into the roadmap. I will include the cheat sheet and the updated API spec for every release while we're working on this.

Yes, this is related around OFS, but I want the other data sources to support all these things, and if they don't, we need to talk

And starting in v0.7.0, backwards compatible APIs will not be supported, so we need to just update all the APIs so that we don't break our app. We should plan for v0.7.0, though it hasn't been released yet.

# FlightSentry Integration Cheatsheet — OpenFareScraper `v0.6.x` Changes

*Target OpenFareScraper Version: `v0.6.7` (REST API `v1`)*  
*Backward Compatibility: All `v0.6.x` additions are additive and non-breaking for existing `v0.5.x` clients, but starting in OpenFareScaper `v0.7.0` all backward compatiple API endpoints will be removed. 

---

## 1. Dual-Engine Routing & Automatic Failback (Google Flights + KAYAK)

**What changed:** OpenFareScraper is no longer a Google Flights–only scraper. It now runs both **Google Flights** and **KAYAK** inside the same serial FIFO Chromium worker, routing US/US-territory/Canada routes to Google Flights (where native `"Exclude Basic Economy"` works) and international routes to KAYAK by default. If Google cannot apply a requested filter (like bags or Exclude-Basic) or enters cooldown while KAYAK is healthy, OpenFareScraper automatically fails back to KAYAK in the same request.

- **New optional request field on `POST /api/v1/scrape`:**
  - `provider?: "google" | "kayak"` — Overrides the instance's configured `scraperRoutingMode` for a single request. Omit it to let OpenFareScraper route automatically.
- **New response `meta` fields on `POST /api/v1/scrape`:**
  - `meta.provider`: `"google" | "kayak" | "both"` — Which engine(s) produced the returned itineraries.
  - `meta.failbackUsed`: `boolean` — `true` if Google failed back to KAYAK automatically.
  - `meta.failbackReasons`: `string[]` — Human-readable reasons why failback occurred (e.g., Google cooldown or unavailable bag stepper).
- **New `RouteItinerary` fields:**
  - `provider?: "google" | "kayak"` — Which engine supplied this specific itinerary (especially useful in `both` mode).
  - `bookingProvider?: string` — Winning KAYAK seller name (e.g., `"British Airways"`, `"Expedia"`).
  - `bookingProviderTier?: "airlines" | "major_otas" | "other_otas"` — KAYAK provider tier (`airlines` is always ON; OTA tiers are opt-in in OpenFareScraper Settings).

---

## 2. Machine-Readable Unapplied Filter Telemetry (`meta.degradedFilters`)

**What changed:** Previously, if a requested filter couldn't be applied (for example, KAYAK has no native `"Exclude Basic Economy"` toggle, or Google couldn't apply a bag filter when failback was off), the caller had no reliable way to tell whether returned fares were filtered or unfiltered. `meta.degradedFilters` now reports the exact list of unapplied filters as typed enum strings.

- **New `meta.degradedFilters` field:**
  - Type: `Array<"exclude_basic_economy" | "carry_on_bags" | "checked_bags">`
  - Empty array `[]` when every requested filter was natively enforced.
- **Recommended FlightSentry handling:**
  - Check `res.meta.degradedFilters?.includes("exclude_basic_economy")` when `fareTier === "Standard"`.
  - Decide whether to display a subtle warning badge (e.g., *"Basic Economy not excluded"* / *"Bag filter unavailable"*) or suppress false price-drop alerts when a returned fare may include Basic Economy or exclude bag fees.

---

## 3. Passengers, Carry-On Bags, Checked Bags & Per-Person Pricing

**What changed:** Scrapes now support multi-passenger searches (`1–9` adults) and per-person baggage filters (`0–1` carry-on, `0–2` checked bags). Because Google Flights reports group totals when `passengers > 1` while KAYAK reports per-person fares, OpenFareScraper now normalizes `price` **strictly per person** across both engines and exposes `totalPrice` (`perPerson × passengers`) alongside it.

- **New optional request fields on `POST /api/v1/scrape`:**
  - `passengers?: number` (`1–9`, default `1`)
  - `carryOnBags?: number` (`0–1` per person, default `0`)
  - `checkedBags?: number` (`0–2` per person, default `0`)
- **Normalized pricing fields:**
  - `ScrapeResponse.price` & `RouteItinerary.price`: Always **per person** (covering the full round-trip when `returnDate` is set).
  - `ScrapeResponse.totalPrice` & `RouteItinerary.totalPrice`: Group total (`price × passengers`).
- **Echoed request metadata:**
  - `meta.passengers`, `meta.carryOnBags`, `meta.checkedBags`.

---

## 4. Exact Round-Trip Queries & Paired `returnSlice`

**What changed:** OpenFareScraper now supports full round-trip searches in a single API call. KAYAK extracts paired outbound + return itineraries in one navigation, while Google Flights encodes native round-trip protobuf slices and resolves returning flights directly via `tfs` field 4 `SelectedLeg` without fragile DOM clicking.

- **New optional request fields on `POST /api/v1/scrape`:**
  - `returnDate?: string` (`YYYY-MM-DD`, must be `>= departureDate`).
  - `returnAirline?: string` (2-char IATA carrier code; requires `returnDate`).
  - `returnFlightNumber?: string` (single or comma-separated return flight numbers; requires `returnDate`).
  - `returnLegs?: ScrapeLegInput[]` (2–4 contiguous return segments from `destination -> origin`; requires `returnDate`).
- **New response fields:**
  - `meta.tripType`: `"one_way" | "round_trip"`
  - `meta.returnDate`: `string | null`
  - `RouteItinerary.returnSlice`: Paired `ReturnFlightSlice` (`airline`, `airlineName`, `flightNumber`, `origin`, `destination`, `departureTime`, `arrivalTime`, `duration`, `durationMinutes`, `stops`, `isNonstop`, `layoverAirports`, `maxLayoverMinutes`, `legs[]`, `codeshares[]`).
- **Rule to remember:** Round-trip queries require a **single exact `departureDate`** and **single exact `returnDate`** (flexible multi-date windows are one-way only).

---

## 5. One-Way Flexible Multi-Date Windows (`±3` Days / Up to 7 Dates)

**What changed:** Instead of sending 3–7 separate HTTP requests to compare nearby departure dates on a one-way trip, FlightSentry can send a single request covering up to 7 calendar dates within a `±3` day span. KAYAK fetches the entire window in **1 browser navigation** using native flexible URLs, while Google Flights queries each date sequentially with jitter.

- **New optional request fields on `POST /api/v1/scrape` (one-way only):**
  - `departureDates?: string[]` — 1–7 `YYYY-MM-DD` dates spanning at most 7 calendar days (`maxDate - minDate <= 6 days`).
  - `departureFlexDays?: 0 | 1 | 2 | 3` — Convenience shorthand that expands a single anchor `departureDate` by `±N` days (cannot be combined with `departureDates[]` or `returnDate`).
- **New response `meta` field:**
  - `meta.requestedDates`: Sorted `string[]` of all queried `YYYY-MM-DD` dates.
  - Each returned `RouteItinerary` includes its exact `departureTime` (`"YYYY-MM-DD HH:MM"`), so FlightSentry can group or compare lowest fares per date.

---

## 6. Codeshare Deduplication (`codeshares[]`)

**What changed:** KAYAK (and `both` mode) often return multiple listings for the exact same physical plane marketed under different codeshare numbers (e.g., `BA178` and `AA6190`). OpenFareScraper now collapses identical physical flights into one itinerary (keeping the lowest price, breaking ties `airlines > major_otas > other_otas`) while preserving alternate flight numbers in `codeshares[]` so specific flight-number tracking still matches.

- **New fields:**
  - `RouteItinerary.codeshares?: string[]`
  - `ReturnFlightSlice.codeshares?: string[]`
- **Matching behavior:** `flightNumber` and `returnFlightNumber` filters automatically match against `codeshares[]` in addition to primary operating `legs[]`.

---

## 7. Dual-Engine Health, Independent Quotas & Pacing Telemetry

**What changed:** Because Google Flights and KAYAK now have completely separate rate caps, jitter ranges, and circuit breakers, a Google `429` or `/sorry/index` cooldown no longer takes down KAYAK. `GET /api/v1/health` now exposes per-engine state and pacing config, and `POST /api/v1/scrape` reports actual jitter waited and browser navigations run so FlightSentry can size timeouts accurately.

- **New fields on `GET /api/v1/health`:**
  - `routingMode`: `"us_ca_google_else_kayak" | "google_only" | "kayak_only" | "both"`
  - `googleFailbackToKayak`: `boolean`
  - `pacing`: `{ google: { minJitterMs, maxJitterMs, settleDelayMs }, kayak: { minJitterMs, maxJitterMs, settleDelayMs } }`
  - `engines`: `{ google: EngineHealthTelemetry, kayak: EngineHealthTelemetry }` — each containing `state`, `circuitBreakerActive`, `rateLimited`, `statusReason`, `retryAfter`, and `usage`.
  - *Note:* Top-level `state` remains `"ready"` if at least one eligible engine is healthy (e.g., Google is in cooldown but failback is enabled and KAYAK is ready).
- **New pacing fields on `POST /api/v1/scrape` `meta`:**
  - `meta.jitterMs`: Actual milliseconds spent waiting in inter-navigation / same-engine pacing jitter (switching Google ↔ KAYAK waits `0ms`).
  - `meta.navigationsRun`: Total Chromium navigations executed for the request (e.g., `1` for KAYAK flex, `2` for Google round-trip or failback, `N` for Google multi-date).
- **Recommended FlightSentry timeout sizing:** Keep HTTP read timeouts at `>= 90,000 ms` (or scale dynamically using `pacing` × date count on multi-date Google searches).

---

## Quick Example: Round-Trip with Passengers & Bags

```json
POST /api/v1/scrape
{
  "origin": ["DCA", "IAD"],
  "destination": "LAX",
  "departureDate": "2027-06-10",
  "returnDate": "2027-06-17",
  "cabinClass": "economy",
  "fareTier": "Standard",
  "currency": "USD",
  "passengers": 2,
  "carryOnBags": 1,
  "checkedBags": 1
}
```

Key response fields to inspect:

```json
{
  "status": "Success",
  "price": 412,
  "totalPrice": 824,
  "currency": "USD",
  "itineraries": [
    {
      "airline": "AA",
      "flightNumber": "3283",
      "price": 412,
      "totalPrice": 824,
      "provider": "kayak",
      "bookingProvider": "American Airlines",
      "bookingProviderTier": "airlines",
      "codeshares": ["BA1521"],
      "returnSlice": {
        "airline": "AA",
        "flightNumber": "2971",
        "origin": "LAX",
        "destination": "DCA"
      }
    }
  ],
  "meta": {
    "tripType": "round_trip",
    "provider": "kayak",
    "failbackUsed": true,
    "failbackReasons": ["Requested checkedBags=1 unavailable on Google route"],
    "degradedFilters": ["exclude_basic_economy"],
    "jitterMs": 0,
    "navigationsRun": 2,
    "passengers": 2,
    "carryOnBags": 1,
    "checkedBags": 1
  }
}
```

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

### Release v1.1.X:
- Price paid minus extras, so that it only tracks the price paid because extras wouldn't be included in the automatic price checks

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