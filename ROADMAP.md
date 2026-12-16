# FlightSentry Roadmap
*Last updated: 2026-12-14*  
*Current Version: v1.1.4*

## Overview
This document tracks planned security hardening, stability fixes, component deduplication, architectural refactoring, database cleanup, and production release milestones for FlightSentry.

## Release Roadmap

### Release v1.1.5: Modal Compositor Stability, Universal Unsaved-Changes Guards & History-Edit Return Flow
- **Eliminate Background React Re-Renders & Chromium Compositor Flashes While Modals Are Open**
  - *Problem:* Opening, interacting with, or closing modals causes visible background flashes due to four compounding issues: (1) `ModalShell.tsx` acquires its body scroll lock inside `useEffect` (after initial paint) and adds `document.body.style.paddingRight` scrollbar compensation on top of `html { scrollbar-gutter: stable }` in `globals.css`, shifting the blurred background layout by ~15px one frame after open and back on close; (2) `ChartScrubberTooltip.tsx` still applies a nested `backdrop-blur-md` inside `HistoryModal`, invalidating `ModalShell`'s outer `backdrop-blur-sm` compositor layer on hover; (3) `DashboardClient.fetchFlights()` replaces all `Flight` object references whenever any single flight updates and passes the full `settings` object into `FlightCard`, `CondensedFlightRow`, and `DashboardToolbar`, breaking `React.memo` across every card in the background grid whenever a quota usage counter increments; and (4) `useFlightHistory` continues 30s/focus polling underneath `z-[60]` sub-modals, `Navbar` and `SystemBanners` process custom-event state updates while modals are open, and `useRouteLookup` fires an unsolicited lookup and `SearchProgressPopup` (`z-[70]`) 600ms after opening Edit on an existing flight.
  - *Proposed Solution:*
    1. Switch `ModalShell.tsx` scroll-lock acquisition to `useLayoutEffect` and skip duplicate `body.style.paddingRight` compensation in `modalState.ts` when `scrollbar-gutter: stable` already reserves the root gutter.
    2. Remove nested `backdrop-blur-md` from `ChartScrubberTooltip.tsx` per `DESIGN_GUIDE.md` §5.2 single-blur-layer rules.
    3. Preserve unchanged `Flight` object references per row in `DashboardClient.fetchFlights()` and scope `React.memo` comparators on `FlightCard`, `CondensedFlightRow`, and `DashboardToolbar` strictly to display- and alert-relevant `settings` fields so quota counter updates never re-render background cards.
    4. Pause `useFlightHistory` focus/interval polling while a `z-[60]` sub-modal is open, defer `Navbar` and `SystemBanners` custom-event refreshes until `isAnyModalOpen()` becomes `false`, and seed `lastQueriedKeyRef` on mount in `useRouteLookup` when editing an existing flight that already has carrier, flight number, origin, and destination populated.
- **Universal `isDirty` Unsaved-Changes Protection & Sticky Footers Across All Form Modals**
  - *Problem:* Auditing all 18 modals revealed that 6 stateful form modals (`ConvertFlightModal`, `ManualPriceEntryModal`, `RebookFlightModal`, `EmailQueueEditModal`, `ImapAccountModal`, and `CreateApiKeyModal` prior to key generation) lack `isDirty` tracking and can be dismissed via `Escape`, `X`, or `Cancel` without warning; `useFlightModalState.isDirty` ignores uncommitted draft text typed into `AirlineTagInput` (`draftAirline`, `draftBookingAirline`, `draftReturnAirline`); and `ImapAccountModal` and `CreateApiKeyModal` render their action buttons inside scrolling `<form>` containers rather than sticky `ModalShell` footers.
  - *Proposed Solution:*
    1. Promote `UnsavedChangesPrompt` to `src/components/common/UnsavedChangesPrompt.tsx` with configurable `zIndexClass` (`z-[60]` over primary `z-50` modals; `z-[65]` over nested `z-[60]` sub-modals) and contextual copy.
    2. Add initial-snapshot `isDirty` detection, `beforeunload` protection, and `UnsavedChangesPrompt` interception on close/cancel/`Escape` across `ConvertFlightModal`, `ManualPriceEntryModal`, `RebookFlightModal`, `EmailQueueEditModal`, `ImapAccountModal`, and `CreateApiKeyModal` (pre-generation view), and include uncommitted `AirlineTagInput` draft strings in `FlightModal` and `ConvertFlightModal` dirty checks.
    3. Move `ImapAccountModal` and `CreateApiKeyModal` action bars outside their scrollable `<form>` bodies into sticky `ModalShell` footers (`DESIGN_GUIDE.md` §5.2).
- **Return to Price History Modal After Editing or Refreshing From History**
  - *Problem:* Clicking **Edit** inside `HistoryModal` navigates from `/dashboard/flights/[id]` to `/dashboard/flights/[id]/edit` (unmounting `HistoryModal` and tearing down its `z-50` backdrop), and clicking **Save & Refresh Results**, **Save Only**, or **Cancel** calls `handleCloseRouteModal()`, returning the user to `/dashboard` instead of back to `HistoryModal`.
  - *Proposed Solution:*
    1. Track history-originated edit sessions in `useDashboardRouteModal.ts` so `HistoryModal` remains mounted at `z-50` while `FlightModal` opens on top at `z-[60]`.
    2. Navigate back to `/dashboard/flights/[id]` (instead of `/dashboard`) on **Save & Refresh Results**, **Save Only**, or **Cancel** when the edit was launched from `HistoryModal`, refreshing both the flight record and `useFlightHistory` data in place.

### Release v1.1.6: OpenFareScraper Engine Attribution Tags (`Google` / `KAYAK`) & Verify on KAYAK Deep Links
- **OpenFareScraper Serving-Engine Attribution Tags (`Google` / `KAYAK`)**
  - *Problem:* OpenFareScraper `v1` reports which engine produced fares via `meta.provider` (`"google" | "kayak" | "both"`) and `RouteItinerary.provider` (`"google" | "kayak"`), but FlightSentry drops `meta.provider` in `openFareScraper.ts`, loses engine provenance completely on `FlightNumber` checks where `metadata` is omitted, and renders only `"OpenFareScraper"` in UI badges without indicating whether Google Flights or KAYAK supplied the price.
  - *Proposed Solution:*
    1. Add nullable `scraperEngine` (`'google' | 'kayak' | 'both' | null`) to `price_history` in `src/db/schema.ts` (with shadow-DB row normalizer, JSON backup export/import support, `Flight` `latestSourceUsed` / `latestScraperEngine` CTE projection, and `/api/v1/flights` OpenAPI serialization), falling back to `metadata[].provider` for historical checks recorded before `v1.1.6`.
    2. Propagate `scraperEngine`, `failbackUsed`, and `failbackReasons` from `openFareScraper.ts` through `DataSourceResult`, `createFlight`, `finalizeFlightCheck`, `datasource_logs`, and `devApiTester`.
    3. Render compact `Google` / `KAYAK` engine tags whenever OpenFareScraper is the active source across `FlightCard`, `CondensedFlightRow`, `HistoryModalHeader`, `HistoryCheckBadges`, `HistoryCheckItinerariesList`, `CarrierBreakdownTable`, and `/api-test`.
- **"Verify on KAYAK" Deep-Link Buttons & Flex-Date Link Accuracy**
  - *Problem:* Dashboard cards, condensed rows, `HistoryModal`, and `/api-test` only provide Google Flights verification links; `HistoryCheckRow.tsx` omits `tripType`, `returnDate`, and fallback `settings.currency` on its Google Flights link (opening one-way searches on round-trip check rows); flexible multi-date cards and headers link to the anchor `departureDate` rather than the winning cheapest date; and `FlightActionBar` crowds 7+ action icons onto a single row (`< 44px` wide on 375px viewports).
  - *Proposed Solution:*
    1. Build `src/utils/kayakUrl.ts` (`buildKayakFlightsUrl` / `getKayakFlightsUrl`) and `src/components/common/KayakIcon.tsx` (`hover:text-[#FF690F] hover:bg-[#FF690F]/15`) encoding one-way and round-trip routes, expanded co-location airport codes, cabin class, adult passenger count, and stops filters.
    2. Add **Verify on KAYAK** buttons next to Google Flights across `FlightActionBar`, `HistoryModalHeader`, `HistoryCheckRow`, `FlexDateComparisonMatrix`, `ApiTestWorkspace`, and `ParityComparisonPanel`.
    3. Resolve flex-date verification links (both Google Flights and KAYAK) to `winningFlex.date` when `departureFlexDays > 0`, fix `HistoryCheckRow` to pass `tripType`, `returnDate`, and `settings?.currency`, and switch `FlightActionBar` on mobile cards (`< sm`) to a 2-row `grid-cols-4` grid so every button preserves `min-h-[44px] min-w-[44px]` touch targets.

### Release v1.1.7: Round-Trip History Tables, Paired Slice Persistence & Conversion Support
- **Complete Round-Trip Return-Flight Details Across History Tables & Chart Tooltips**
  - *Problem:* On round-trip watches and bookings, `CarrierBreakdownTable` (`carrierMatrix.ts`), `HistoryCheckRow`, and `ChartScrubberTooltip` display only outbound flight numbers, outbound times, and outbound airports—omitting return dates, return carrier/flight numbers, return departure/arrival times (`+1` day offsets), return physical airports, return stops/layovers, and per-person vs. group total pricing; `FlightNumber` checks without `monitorRouteAlternatives` store `metadata = null` (discarding paired slice details from check history); and `carrierDiversity.ts` / `stopDiversity.ts` deduplicate solely on outbound keys, dropping distinct return flights that share the same outbound leg and price.
  - *Proposed Solution:*
    1. Include return-slice identifiers (`returnAirline`, `returnFlightNumber`, `returnOrigin`, `returnDestination`, `returnDepartureTime`) in `carrierDiversity.ts` and `stopDiversity.ts` deduplication keys, and persist the matched paired `RouteItinerary` in `price_history.metadata` on `FlightNumber` checks.
    2. Extend `CarrierMatrixRow` / `CarrierDepartureDetail` in `carrierMatrix.ts` with return-slice fields (`returnFlightIdentifier`, `returnRoute`, `returnScheduleDetail`, `returnStops`, `returnLayoverAirports`, `returnCodeshares`) and render stacked `OUT` / `RET` flight, date, time (`+1`), stop, and price rows across `CarrierBreakdownDesktopTable`, `CarrierBreakdownMobileCards`, `HistoryCheckRow`, `HistoryCheckItinerariesList`, and `ChartScrubberTooltip`.
- **Round-Trip Convert-to-Booked & Return-Slice Search Preference Filtering**
  - *Problem:* `ConvertFlightModal` has no return-leg inputs when converting a Round-Trip `Route` watch to `Booked` or `Flight Watch` (leaving `returnAirline` and `returnFlightNumber` `null`, which breaks two-step round-trip checks and subsequent `FlightModal` edits), and `itineraryFilter.ts` / `stopFilter.ts` / `itineraryMatcher.ts` only evaluate outbound stops, layovers, redeyes, and carrier inclusions/exclusions.
  - *Proposed Solution:*
    1. Add return-flight candidate pre-filling, return nonstop/layover inputs (`ReturnFlightSection` / connecting return legs), and Zod/service validation to `ConvertFlightModal`, `useConvertFlightState`, `publicFlightConvertSchema`, and `convertFlight()` whenever `flight.tripType === 'round_trip'`.
    2. Extend `filterItinerariesBySearchPreferences()`, `isNonstopItinerary()`, and `itineraryMatcher.ts` carrier filters so `maxStops`, `noRedeye`, `maxLayoverMinutes`, `excludedConnectingAirports`, `includedAirlines`, and `excludedAirlines` are enforced across both outbound and return slices on round-trip queries.

### Release v1.1.8: Data-Source API Contract Hardening, Degraded-Baseline Alert Parity & Dev Tester Parity
- **Align `SearchApi.io`, `SerpAPI` & `OpenFareScraper` Adapters Strictly With Upstream API Specifications**
  - *Problem:* Auditing all provider adapters against official API documentation uncovered multiple contract bugs: (1) `searchapi.ts` sends SerpAPI parameter names `exclude_conns` and `max_duration` instead of SearchApi.io's documented `excluded_connecting_airports` and `max_flight_duration` (`<= 1800`), omits `layover_duration_max` and `gl=us`, appends `api_key` to the URL query string instead of `Authorization: Bearer`, and misses `'exclude_basic_economy'` degradation on international Standard Economy searches when `checkedBags >= 1`; (2) `serpapi.ts` omits `gl=us` when sending `exclude_basic=true` (required by SerpAPI and restricted to US domestic routes), omits `layover_duration` and `deep_search=true`, and passes `baggage.effectiveCheckedBags` (inflated by the `+1` Standard-fare proxy) to `synthesizeMeteredDegradedFilters`, flagging false `checked_bags` degradation when the user requested `0` checked bags; (3) both metered adapters omit `returnAirline` from Step 1 `include_airlines` on mixed-carrier round-trips and discard `monitorRouteAlternatives` on Step 2 `departure_token` lookups; and (4) `openFareScraper.ts` can send `> 20` carrier codes in `includedAirlines` / `excludedAirlines` when expanding `STAR_ALLIANCE` (25 carriers, tripping OpenFareScraper's `maxItems: 20` Zod limit with HTTP 400), undercounts navigations on `both`/failback round-trip timeouts, and sets `OPENFARESCRAPER_MIN_VERSION = '0.5.5'` despite requiring `v0.6.6+` `v1` schemas.
  - *Proposed Solution:*
    1. Fix `searchapi.ts` to send `Authorization: Bearer <apiKey>`, `excluded_connecting_airports`, `max_flight_duration` (clamped to `<= 1800`), `layover_duration_max`, and `gl=us` (for US Basic Economy exclusion), and record `'exclude_basic_economy'` in `degradedFilters` on international Standard Economy queries when `explicitCheckedBags >= 1`.
    2. Fix `serpapi.ts` to scope `exclude_basic=true` + `gl=us` to US routes (marking non-US routes as `exclude_basic_economy` degraded), pass `baggage.explicitCheckedBags` into `synthesizeMeteredDegradedFilters('serpapi', ...)`, and send `layover_duration` and `deep_search=true`.
    3. Update two-step round-trip `FlightNumber` queries in `serpapi.ts` and `searchapi.ts` to include both outbound and return carriers in Step 1 `include_airlines` / `included_airlines` and retain route alternatives when `monitorRouteAlternatives === 1`.
    4. Cap `openFareScraper.ts` `includedAirlines` / `excludedAirlines` request arrays to `<= 20` items (delegating >20-carrier alliance filtering to `itineraryMatcher.ts`), refine `computeScraperTimeoutMs` navigation counts for round-trip/failback runs, surface `health.updateAvailable` in `SelfHostedScraperCard`, and raise `OPENFARESCRAPER_MIN_VERSION` to `'0.6.6'` (recommended `'0.6.7'`).
- **Degraded-Baseline Price-Drop Alert Parity, Email Queue Multi-Passenger Scaling & `/api-test` Round-Trip Support**
  - *Problem:* `finalizeFlightCheck.ts` never passes `baselineDegradedFilters` into `evaluatePrice()`, permanently suppressing automated price-drop alerts on watched flights whose initial baseline check had the same degraded filter; `EmailQueueEditModal` previews `passengers = 1` for unmatched bookings while `applyNewBookingEvent` divides `item.price` by `settings.defaultPassengers` without exposing a passenger selector; pinning a flex date in `updateFlight.ts` leaves `baselinePrice` anchored to a discarded date's lower price; and `/api-test` omits `returnAirline` / `returnFlightNumber` inputs and `tripType` / `returnDate` verification deep links.
  - *Proposed Solution:*
    1. Look up the baseline check's `degradedFilters` in `finalizeFlightCheck.ts` and pass `baselineDegradedFilters` to `evaluatePrice()` so drops compare apples-to-apples when baseline and current checks share the same filter state.
    2. Add an explicit `passengers` field (`1–9`, defaulting to matched flight passengers or `settings.defaultPassengers`) to `EmailQueueItem` / `EmailQueueEditModal` / `applyNewBookingEvent` so preview and persisted per-person benchmarks match, and align `baselinePrice` when pinning a flex-date route watch to an exact date.
    3. Expose `returnAirline` and `returnFlightNumber` in `TestQueryForm.tsx` / `devApiTester.ts` when `tripType === 'round_trip'` and pass `tripType` and `returnDate` to `/api-test` verification links.

### Release v1.1.9: Co-Terminal Open-Jaw Round-Trips (`LHR → FLR` / `FLR → LCY`)
- **Co-Terminal Round-Trip Flight Tracking & Email Scanner PNR Pairing**
  - *Problem:* Airlines such as British Airways sell round-trip fares departing one metropolitan co-terminal and returning to a sister airport (e.g., outbound `LHR → FLR`, return `FLR → LCY`), but `flightSchema` blocks multi-airport codes in `FlightNumber` / `Booked` modes unless `monitorRouteAlternatives === 1`, `FlightModal` has no optional return-leg airport override, and `pairRoundTripEmailEvents()` fails to pair co-terminal legs sharing a PNR because `matchesAirportOrMetro('LHR', 'LCY')` evaluates to `false`.
  - *Proposed Solution:*
    1. Add optional `returnOrigin` and `returnDestination` columns to `flights` and `email_queue` (with shadow-DB migration, Zod co-location validation requiring sister airports within the same metro/regional cluster or explicit pair, JSON backup support, and Public API serialization).
    2. Add an optional **Different Return Co-Terminal Airport** disclosure to `ReturnFlightSection` (`FlightModal`) and `ConvertFlightModal` that automatically expands upstream round-trip airport pools (e.g., `origin: ["LHR", "LCY"]`, `destination: ["FLR"]`) across `OpenFareScraper`, `SerpAPI`, and `SearchApi.io` while matching exact directional airports (`LHR → FLR` outbound, `FLR → LCY` return) in `itineraryMatcher.ts`.
    3. Add `areCoLocatedAirports()` in `coLocations.ts` and update `pairRoundTripEmailEvents()` so outbound and return confirmation legs sharing a PNR across sister metro/regional airports pair into a single `round_trip` event automatically.
    4. Document the cross-repository OpenFareScraper enhancement (`returnOrigin` / `returnDestination` on `POST /api/v1/scrape`) required before enabling strict asymmetric co-terminal filtering on unpinned `Route` searches.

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

### Release v1.2.X: Oneway / RT intelligence
- if two one-way flights are detected to and from the same destination or co-location, the user should be prompted to be like, would you also like to track this as a round fare to see if it's cheaper that way? With the note that this will use more tokens.
- and when setting up a round-tripped airfare, you should also be given the option to track it as two separate one-way fares to see if that's cheaper. With the note that this will use more tokens.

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
- Grab flight times for manual flights option
- Points path via chromium?